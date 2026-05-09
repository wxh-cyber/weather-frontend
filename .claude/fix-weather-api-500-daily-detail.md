# 天气 API 500 错误修复记录：DailyWeatherPanel 降级保护

**日期：** 2026-05-09
**分支：** main
**修复人：** Claude Code

---

## 问题描述

进入城市详情页「单日天气」子页面时，`GET /api/weather/daily-detail?cityId=xxx` 返回 500，导致 `DailyWeatherPanel.vue` 的 catch 块将 `detailItems.value` 清空为 `[]`，页面白屏（仅显示错误提示，无任何数据）。

同一问题也体现在 `GET /api/weather/daily?cityId=xxx` 返回 500 时，`TemperatureTrendView.vue` 和 `WeatherCityOverview.vue` 的降级行为（这两个组件已有正确降级，无需修改）。

---

## 根因分析（R-0-C）

**文件：** `src/components/weather/overview/DailyWeatherPanel.vue`，`fetchDailyDetail` 方法（第 126–147 行）

后端 `GET /api/weather/daily-detail` 的 500 触发路径：

1. 该城市在数据库中无 `weatherSnapshot` 记录（首次访问或缓存过期）。
2. 后端调用 open-meteo 第三方 API 失败（网络不通、API 限流、服务不可用）。
3. `WeatherService.requireSnapshot` 抛出 `InternalServerErrorException('天气数据获取失败，请稍后重试')`。

这是**预期内的服务降级边界**，不是代码 bug。前端 catch 块的正确行为是：

- 写入 `errorMessage`，展示错误提示。
- **不清空 `detailItems`**，保留已有数据（或从 bundle 降级）。
- `loading` 在 `finally` 中释放（已有，无需修改）。

**修复前的错误行为：**

```typescript
} catch (error) {
  detailItems.value = []  // 错误：清空数据导致白屏
  errorMessage.value = error instanceof Error ? error.message : '单日天气获取失败'
}
```

---

## 修复内容

**文件：** `src/components/weather/overview/DailyWeatherPanel.vue`

**修改前：**
```typescript
} catch (error) {
  detailItems.value = []
  errorMessage.value = error instanceof Error ? error.message : '单日天气获取失败'
} finally {
  loading.value = false
}
```

**修改后：**
```typescript
} catch (error) {
  errorMessage.value = error instanceof Error ? error.message : '单日天气获取失败'
  if (!detailItems.value.length) {
    const bundled = props.city.weather?.dailyDetail?.items
    if (bundled?.length) {
      detailItems.value = bundled
      syncSelectedDate()
      activePeriod.value = getInitialPeriod()
    }
  }
} finally {
  loading.value = false
}
```

**降级策略：**

1. 写入 `errorMessage`，展示错误提示（不白屏）。
2. 若 `detailItems` 已有数据（上次成功加载），保留不动。
3. 若 `detailItems` 为空（首次加载失败），尝试从 `props.city.weather?.dailyDetail?.items`（bundle 数据）降级填充。
4. bundle 也为空时，`detailItems` 保持空数组，页面展示错误提示而非白屏。

---

## 其他组件状态确认（无需修改）

| 组件 | API | 降级状态 |
|------|-----|---------|
| `WeatherCityOverview.vue` | `getCurrentWeather` | ✓ 已有独立 try/catch，降级到 bundle |
| `WeatherCityOverview.vue` | `getHourlyWeather` | ✓ 已有独立 try/catch，降级到 bundle |
| `WeatherCityOverview.vue` | `getDailyWeather` | ✓ 已有独立 try/catch，降级到 bundle |
| `TemperatureTrendView.vue` | `getDailyWeather` | ✓ 已有独立 try/catch，调用 `applyBundledDailyItems()` |
| `DailyWeatherPanel.vue` | `getDailyWeatherDetail` | ✓ **本次修复** |

---

## 验证结果

```
Test Files  4 passed (4)
Tests       47 passed (47)
```

涉及文件：
- `src/store/__tests__/city.spec.ts` — 37 tests passed
- `src/components/weather/__tests__/overview/DailyWeatherPanel.spec.ts` — 4 tests passed
- `src/views/weather/__tests__/detail/DailyWeatherView.spec.ts` — 3 tests passed
- `src/views/weather/__tests__/detail/CityDetail.spec.ts` — 3 tests passed

---

## 审查核销

| 编号 | 核销项 | 状态 |
|------|--------|------|
| R-0-A | 后端 `getCitySummary` 已包裹 `try/catch`（上次修复） | ✓ 已核销 |
| R-0-B | 前端 `fetchCities` catch 保留 cities，finally 释放 loading | ✓ 已核销 |
| R-0-C | 天气 API 独立降级，catch 不清空数据，不影响 cityStore | ✓ **本次核销** |
| R-0-D | 409 error 消息不被刷新过程覆盖（上次修复） | ✓ 已核销 |

**结论：批准** — 所有四项根因均已核销。
