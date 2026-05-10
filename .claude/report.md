# 问题报告：90d 模式仍只显示约 3 个旬

**日期：** 2026-05-10  
**分支：** no-map  
**排查人：** 架构师集中排查（第三轮）  
**状态：** 根因已确认，共发现 3 个独立缺陷

---

## 一、项目结构梳理

### 后端（weather-backend）

```
src/weather/
├── weather.controller.ts   — 路由层，暴露 GET /weather/daily 和 GET /weather/trend
├── weather.service.ts      — 业务逻辑，getTemperatureTrend() 处理 90d 路径
├── weather.provider.ts     — 数据获取，fetchForecast() 上限 16 天，fetchClimateForecast() 调 Climate API
├── dto/get-trend.dto.ts    — period 字段，合法值 [7, 15, 30, 90]
└── weather.types.ts        — 类型定义
```

关键约束（来自 CLAUDE.md）：
- `WeatherProvider.fetchForecast` 不可修改，Open-Meteo 免费层 forecast_days 上限 16 天
- `WeatherService.getUsableSnapshot` 不可修改
- 90d 路径走 `GET /weather/trend?cityId=...&period=90`，由 Climate API 提供数据

### 前端（weather-frontend）

```
src/
├── views/weather/detail/TemperatureTrendView.vue   — 页面入口，管理 dailyItems / dailyItems90d
├── components/weather/overview/
│   ├── WeeklyTemperatureTrendPanel.vue             — 图表容器，向 ForecastRangePanel 传 dailyItems
│   └── ForecastRangePanel.vue                     — 旬桶分组 + ECharts 折线图
└── service/weather.ts                             — API 封装，getDailyWeather() / 无 getTrend()
```

---

## 二、完整数据流（90d 路径）

```
用户切换 90d
  └─ TemperatureTrendView.vue:60
       handleRangeModeChange('90d')
         └─ getDailyWeather(cityId, 90)          ← 调用 GET /weather/daily?days=90
              └─ 后端 WeatherController.getDailyWeather()
                   └─ WeatherService.getDailyWeather()
                        └─ requireSnapshot() → getUsableSnapshot()
                             └─ fetchForecast() → forecast_days=16（上限）
                                  └─ 返回最多 16 条 daily items
         └─ dailyItems90d.value = response.data.items  ← 实际只有 ≤16 条

  └─ WeeklyTemperatureTrendPanel.vue:492
       :daily-items="forecastRangeMode === '90d'
         ? (props.dailyItems90d?.length ? props.dailyItems90d : props.dailyItems)
         : props.dailyItems"
         └─ 传入 ForecastRangePanel 的 dailyItems = dailyItems90d（≤16 条）

  └─ ForecastRangePanel.vue:91
       allForecastDays = props.dailyItems.slice(0, 90)  ← 最多 16 条
         └─ tenDayBuckets 按月份上中下旬分组
              └─ 16 天数据最多跨 2 个月，产生 3~4 个旬桶，而非预期的 9 个
```

---

## 三、根因分析：3 个独立缺陷

### 缺陷 1（核心）：前端调用了错误的接口

**位置：** [TemperatureTrendView.vue:60](../src/views/weather/detail/TemperatureTrendView.vue#L60)

```ts
// 当前（错误）
const response = await getDailyWeather(selectedCity.value.cityId, 90)
```

`getDailyWeather` 调用的是 `GET /weather/daily`，该接口走 `WeatherService.getDailyWeather()` → `requireSnapshot()` → `fetchForecast()`，而 `fetchForecast` 的 `forecast_days` 被硬性限制在 16 天（Open-Meteo 免费层上限）。

**正确接口：** `GET /weather/trend?cityId=...&period=90`，对应 `WeatherService.getTemperatureTrend(cityId, 90)`，该方法会调用 Climate API 获取 90 天数据，并按旬分组返回 `groups` 字段。

**影响：** 无论前端逻辑多正确，数据源最多 16 条，永远无法产生 9 个旬桶。

---

### 缺陷 2（次要）：后端 `/weather/daily` 接口忽略 `days` 参数

**位置：** [weather.controller.ts:19-22](../src/weather/weather.controller.ts#L19-L22)

```ts
@Get('daily')
getDailyWeather(@Query('cityId') cityId: string) {
  return this.weatherService.getDailyWeather(cityId);
  // days 参数从未被接收或传递
}
```

即使前端传入 `days=90`，后端完全忽略该参数，始终返回 `forecast_days=16` 的快照数据。这是一个接口契约缺失问题——前端 `getDailyWeather(cityId, days?)` 的 `days` 参数在后端没有对应实现。

**注意：** 即使后端实现了 `days` 参数，Open-Meteo 免费层的 `forecast_days` 上限仍为 16，无法返回 90 天预报数据。因此修复缺陷 1（改用 `/weather/trend`）才是正确路径，缺陷 2 是派生问题。

---

### 缺陷 3（隐性）：WeeklyTemperatureTrendPanel 的 tenDayBuckets 读取了错误的数据源

**位置：** [WeeklyTemperatureTrendPanel.vue:100](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue#L100)

```ts
const tenDayBuckets = computed<DailyTrendItem[]>(() => {
  for (const item of allTrendDays.value) {
    const source = (props.dailyItems ?? []).find(...)  // ← 读 dailyItems，非 dailyItems90d
```

`allTrendDays` 基于 `props.dailyItems`（16 天预报），而 `tenDayBuckets` 内部又再次从 `props.dailyItems` 查找数据。即使 `ForecastRangePanel` 收到了正确的 90 天数据，`WeeklyTemperatureTrendPanel` 自身的旬桶图表（上方的 ECharts 图）仍然只会显示 ≤16 天的分组结果。

这是一个独立于缺陷 1 的问题：即便缺陷 1 修复后，`WeeklyTemperatureTrendPanel` 的 `tenDayBuckets` 也需要改为读取 `props.dailyItems90d`（或从 trend 接口返回的 groups 数据）。

---

## 四、接口对比

| 接口 | 数据来源 | 返回天数 | 是否支持 90d |
|------|---------|---------|------------|
| `GET /weather/daily` | Open-Meteo Forecast API | ≤16 天 | 否 |
| `GET /weather/trend?period=90` | Open-Meteo Climate API | 90 天，按旬分组 | 是 |
| `GET /weather/trend?period=7/15/30` | 复用 Forecast 快照 slice | 7/15/30 天，flat days 数组 | — |

`/weather/trend?period=90` 的响应结构：

```json
{
  "code": 0,
  "data": {
    "cityId": "...",
    "cityName": "...",
    "period": 90,
    "dataSource": "climate",
    "groups": [
      { "label": "5月中旬", "startDate": "2026-05-11", "endDate": "2026-05-20", "days": [...] },
      { "label": "5月下旬", ... },
      ...
    ]
  }
}
```

注意：`/weather/trend?period=90` 返回的是 `groups`（已按旬分组），而非 `items`（flat 数组）。前端需要适配这个结构差异。

---

## 五、修复方向

### 修复缺陷 1（必须）

在 [service/weather.ts](../src/service/weather.ts) 中新增 `getTemperatureTrend` 函数：

```ts
export interface TemperatureTrendGroup {
  label: string
  startDate: string
  endDate: string
  days: WeatherDailyItem[]
}

export interface TemperatureTrendResponse {
  code: number
  message: string
  data: {
    cityId: string
    cityName: string
    period: 7 | 15 | 30 | 90
    dataSource: 'forecast' | 'climate'
    days?: WeatherDailyItem[]      // period=7/15/30
    groups?: TemperatureTrendGroup[] // period=90
  }
}

export const getTemperatureTrend = (cityId: string, period: 7 | 15 | 30 | 90) => {
  return http.get<never, TemperatureTrendResponse>('/weather/trend', {
    params: { cityId, period },
  })
}
```

在 [TemperatureTrendView.vue:60](../src/views/weather/detail/TemperatureTrendView.vue#L60) 中将 `getDailyWeather(cityId, 90)` 替换为 `getTemperatureTrend(cityId, 90)`，并将返回的 `groups` 数据展平为 `WeatherDailyItem[]` 后赋给 `dailyItems90d`，或直接将 `groups` 传递给 `ForecastRangePanel`（需调整 props 类型）。

### 修复缺陷 3（必须，与缺陷 1 同步）

在 [WeeklyTemperatureTrendPanel.vue:100](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue#L100) 中，`tenDayBuckets` 的数据源改为 `props.dailyItems90d`（当 `forecastRangeMode === '90d'` 时）。

### 缺陷 2（可选）

后端 `/weather/daily` 接口的 `days` 参数可以不实现，因为正确路径是 `/weather/trend`。如需保持接口一致性，可在 controller 接收 `days` 参数但忽略（或记录日志），避免前端误用。

---

## 六、验证方法

修复后，在浏览器 DevTools Network 面板验证：

1. 切换到 90d 模式时，请求应为 `GET /api/weather/trend?cityId=...&period=90`（而非 `/weather/daily`）
2. 响应体中 `data.groups.length` 应为 8~9（取决于当前日期在月份中的位置）
3. `ForecastRangePanel` 的旬桶芯片数量应为 8~9 个，跨越 3 个月
4. `WeeklyTemperatureTrendPanel` 上方的 ECharts 图 x 轴应显示 8~9 个旬标签

---

## 七、前端代码现状评估（更新）

| 组件 / 文件 | 状态 | 说明 |
|------------|------|------|
| `service/weather.ts` — `getDailyWeather` | ✗ 误用 | 90d 应调 `/weather/trend`，非 `/weather/daily` |
| `TemperatureTrendView.vue` — `handleRangeModeChange` | ✗ 调错接口 | 需改为 `getTemperatureTrend(cityId, 90)` |
| `WeeklyTemperatureTrendPanel.vue` — `tenDayBuckets` | ✗ 数据源错误 | 读 `dailyItems` 而非 `dailyItems90d` |
| `ForecastRangePanel.vue` — `tenDayBuckets` 分组逻辑 | ✓ 正确 | 依赖输入数据量，数据充足时可产生 9 旬 |
| `ForecastRangePanel.vue` — 数据到达后重新渲染 | ✓ 正确 | watch 逻辑无误 |

**结论：** 问题根源在前端调用了错误的后端接口，导致数据量不足。后端 `/weather/trend?period=90` 接口实现完整，Climate API 集成正常，无需修改后端代码。
