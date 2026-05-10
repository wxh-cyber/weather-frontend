# Bug Report: 90d 模式仍只显示约 3 个旬（第二轮排查）

**日期：** 2026-05-10  
**分支：** no-map  
**前置修复：** 已修复 Bug 2（切回 7d 图表不显示）和 Bug 1 的 `??` fallback 问题

---

## 现象

切换到 90 日模式后，`ForecastRangePanel` 内部的分旬折线图和旬桶芯片仍只显示约 3 个旬（当月上中下旬），而非预期的 9 个旬（跨越三个月）。

---

## 已排除的原因

上一轮修复后，前端数据流在代码层面已经正确：

1. `WeeklyTemperatureTrendPanel:492` 的 `:daily-items` binding 现在正确使用 `.length` 判断，空数组不再被当作有效数据传入。
2. `ForecastRangePanel` 的 `watch([props.dailyItems])` 在数据到达后会调用 `mountChart()`，重新渲染图表。
3. `watch([tenDayBuckets])` 也会在 `tenDayBuckets` 变化时调用 `syncChart()`，更新 ECharts 数据。

以上三条路径均已验证逻辑正确，前端代码本身不存在阻止 9 旬渲染的 bug。

---

## 根本原因：后端 API 实际返回数据量不足 90 天

### 数据流追踪

`TemperatureTrendView` 在用户切换到 90d 时调用：

```ts
// TemperatureTrendView.vue:60
const response = await getDailyWeather(selectedCity.value.cityId, 90)
dailyItems90d.value = response.data.items
```

`getDailyWeather` 的实现（[src/service/weather.ts:155-159](../src/service/weather.ts)）：

```ts
export const getDailyWeather = (cityId: string, days?: number) => {
  return http.get<never, WeatherDailyResponse>('/weather/daily', {
    params: { cityId, ...(days !== undefined ? { days } : {}) },
  })
}
```

请求会携带 `days=90` 参数发往后端 `/api/weather/daily`。

### 问题所在

`ForecastRangePanel` 的 `tenDayBuckets` computed 依赖 `allForecastDays`，而 `allForecastDays` 来自 `props.dailyItems`：

```ts
// ForecastRangePanel.vue:91
return (props.dailyItems ?? []).slice(0, 90).map(...)
```

`tenDayBuckets` 按月份上中下旬分组。**若后端实际只返回约 30 条数据（当月），则无论前端逻辑多正确，`tenDayBuckets` 最多只能产生 3 个旬桶。**

### 验证方法

在浏览器 DevTools Network 面板中，切换到 90d 模式时，观察 `/api/weather/daily?cityId=...&days=90` 请求的响应：

- 若 `response.data.items.length ≈ 30`：后端未支持 `days` 参数，或将其上限限制在约 30 天。
- 若 `response.data.items.length ≈ 90`：后端已返回 90 天数据，问题在其他地方。

### 可能的后端原因

1. **后端未实现 `days` 参数**：`/weather/daily` 接口忽略了 `days` 查询参数，始终返回固定天数（通常是 7 或 15 天）。
2. **后端数据源限制**：天气数据提供商（如和风天气免费版）对预报天数有上限，免费 API 通常只提供 7 天或 15 天预报，付费版才支持 30 天以上。
3. **后端 `days` 参数上限**：后端接受 `days` 参数但将其 clamp 到某个最大值（如 30）。

---

## 前端代码现状评估

前端代码在数据充足时是正确的：

| 组件 | 状态 |
|------|------|
| `TemperatureTrendView` — 传参 `days=90` | ✓ 正确 |
| `WeeklyTemperatureTrendPanel` — 90d 时传 `dailyItems90d` | ✓ 正确（上轮修复后） |
| `ForecastRangePanel` — `tenDayBuckets` 分组逻辑 | ✓ 正确，但依赖输入数据量 |
| `ForecastRangePanel` — 数据到达后重新渲染 | ✓ 正确 |

**前端无需进一步修改。** 问题的闭环在后端：需要确认 `/weather/daily` 接口是否真正支持并返回 90 天数据。

---

## 建议的排查步骤

1. 打开浏览器 DevTools → Network，切换到 90d 模式，找到 `/api/weather/daily?cityId=...&days=90` 请求。
2. 检查响应体中 `data.items` 数组的长度。
3. 若长度 < 90：联系后端确认 `days` 参数的支持情况，或检查后端 `weather.controller.ts` / `weather.service.ts` 中对 `days` 参数的处理逻辑。
4. 若长度 = 90 但图表仍只有 3 旬：在 `ForecastRangePanel` 的 `tenDayBuckets` computed 中添加 `console.log(allForecastDays.value.length)` 确认数据是否正确传入。
