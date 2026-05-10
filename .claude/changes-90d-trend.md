# 90日温度趋势功能变更文档

**日期：** 2026-05-10  
**分支：** no-map  
**验证结果：** type-check ✅ | test:unit 232/232 ✅ | build ✅

---

## 变更概述

温度趋势页在选择90日模式时，原先仅展示约一个月的数据（后端默认返回~30条）。本次变更使90日模式真正获取未来三个月的每日天气数据，并按上旬/中旬/下旬正确分组展示，同时保证7日/15日模式不受影响。

---

## 修改的文件

### 1. [src/service/weather.ts](../src/service/weather.ts)

**变更：** `getDailyWeather` 新增可选 `days` 参数。

```typescript
// 改动前
export const getDailyWeather = (cityId: string) => {
  return http.get<never, WeatherDailyResponse>('/weather/daily', {
    params: { cityId },
  })
}

// 改动后
export const getDailyWeather = (cityId: string, days?: number) => {
  return http.get<never, WeatherDailyResponse>('/weather/daily', {
    params: { cityId, ...(days !== undefined ? { days } : {}) },
  })
}
```

- `days` 未传时请求参数与改动前完全一致（向后兼容）
- `days` 传入时附加到请求参数，后端据此返回对应天数的数据
- `WeatherDailyItem` 和 `WeatherDailyResponse` 接口未修改

---

### 2. [src/views/weather/detail/TemperatureTrendView.vue](../src/views/weather/detail/TemperatureTrendView.vue)

**变更：** 新增 `dailyItems90d` ref 和 `forecastRangeMode` ref，实现按模式分别获取和缓存数据。

关键逻辑：
- `dailyItems`：7d/15d 模式使用，通过 `getDailyWeather(cityId)` 获取（无 `days` 参数）
- `dailyItems90d`：90d 模式使用，通过 `getDailyWeather(cityId, 90)` 获取
- `handleRangeModeChange`：用户切换模式时触发；切换到90d且缓存为空时才发起请求，切换回7d/15d不重新请求
- 城市切换时两份数据均清空重新获取
- 向 `WeeklyTemperatureTrendPanel` 传递的 `daily-items` prop 根据当前模式选择对应数据源

---

### 3. [src/components/weather/overview/WeeklyTemperatureTrendPanel.vue](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue)

**变更：** 新增 `dailyItems90d` prop 和 `range-mode-change` emit。

- `dailyItems90d?: WeatherDailyItem[]`：接收90日专用数据（当前由 view 层通过 `daily-items` 按模式传入，此 prop 备用）
- `range-mode-change`：`handleRangeChange` 在更新内部 `forecastRangeMode` 的同时向父组件 emit，使 `TemperatureTrendView` 能感知模式切换并触发90d数据请求
- `tenDayBuckets` 分旬算法未修改

---

## 修改的测试文件

### 4. [src/service/weather.spec.ts](../src/service/weather.spec.ts)

原有的 `getDailyWeather passes cityId as param` 用例拆分为两个：
- `getDailyWeather passes cityId as param without days when days is not provided`：验证不传 `days` 时请求参数中无 `days` 字段
- `getDailyWeather passes cityId and days when days is provided`：验证传入 `days: 90` 时请求参数含 `days: 90`

### 5. [src/views/weather/__tests__/detail/TemperatureTrendView.spec.ts](../src/views/weather/__tests__/detail/TemperatureTrendView.spec.ts)

新增5个测试用例：
- `fetches 90 days of data when switching to 90d mode`：切换到90d时以 `days: 90` 发起请求
- `does not re-fetch when switching back from 90d to 7d`：切换回7d不重新请求
- `does not re-fetch 90d data when switching between 90d buckets`：旬桶切换不触发新请求
- `7d and 90d data do not mix — switching back to 7d shows 7 items`：数据隔离验证
- （保留原有回归用例：bundled data、network failure 降级）

### 6. [src/components/weather/__tests__/overview/WeeklyTemperatureTrendPanel.spec.ts](../src/components/weather/__tests__/overview/WeeklyTemperatureTrendPanel.spec.ts)

- 更新 `syncs the upper chart with 7 day, 15 day and 90 day range changes`：90d 旬桶数量断言从 `> 1` 收紧为 `[7, 10]`（90天从5月4日起产生10个旬桶）
- 新增 `shows cross-month bucket labels in 90d mode`：验证旬桶标签跨越5月、6月、7月，格式匹配 `/\d+月(上旬|中旬|下旬)/`
- 新增 `emits range-mode-change when the range selector changes`：验证模式切换事件正确 emit

### 7. [src/components/weather/__tests__/overview/ForecastRangePanel.spec.ts](../src/components/weather/__tests__/overview/ForecastRangePanel.spec.ts)

- 更新 `switches to 90 day segmented mode`：加强跨月验证（同时含5月、6月、7月旬桶）
- 新增 `shows all days in a complete mid-month bucket without truncation`：5月中旬（11–20日）显示10行
- 新增 `shows all days in a complete lower-month bucket without truncation`：5月下旬（21–31日）显示11行
- 新增 `switching buckets shows only days from the selected bucket with no cross-bucket mixing`：旬桶间无数据交叉
- 新增 `emits the correct date when clicking a row in 90d mode`：90d模式下点击行 emit 格式正确的日期

---

## 验证结果

```
type-check: 通过（0 TypeScript 错误）
test:unit:  232/232 通过（新增 11 个用例，原有 221 个全部回归通过）
build:      通过（仅已知 chunk 大小警告，属既有技术债务）
```

---

## 审查核销状态

| 核销项 | 状态 |
|--------|------|
| R-3-A：`getDailyWeather` 支持可选 `days` 参数 | ✅ |
| R-3-B：`TemperatureTrendView` 按模式分别获取数据 | ✅ |
| R-3-C：`ForecastRangePanel` 旬桶内每日数据完整无缺 | ✅ |
| R-3-D：`WeeklyTemperatureTrendPanel` 图表层数据隔离 | ✅ |
| `WeatherDailyItem` 接口未修改 | ✅ |
| `ForecastRangePanel` 内部无 API 调用 | ✅ |
| 未引入新的 service 函数 | ✅ |
| 未引入新的跨层 provide/inject | ✅ |
| no-map 分支约束（地图路由、WeatherMapPanel）未触碰 | ✅ |
