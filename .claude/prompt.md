# 修复任务：移除 90d 选项 + 修复缺陷 2 & 3

基于 `.claude/report.md` 的排查结论，本次任务范围如下：

1. **移除 90d 功能入口**（不再展示 90 天数据）
2. **修复缺陷 2**：前端 `getDailyWeather` 的 `days` 参数在后端被忽略，需清理前端的无效传参
3. **修复缺陷 3**：`WeeklyTemperatureTrendPanel` 的 `tenDayBuckets` 读取了错误的数据源

---

## 任务 1：移除 90d 功能入口

### 1.1 ForecastRangePanel.vue

文件：[src/components/weather/overview/ForecastRangePanel.vue](../src/components/weather/overview/ForecastRangePanel.vue)

- 将 `rangeOptions` 数组中的 `{ value: '90d', label: '90日' }` 条目删除
- 将 `RangeOption` 类型从 `'7d' | '15d' | '90d'` 改为 `'7d' | '15d'`
- 删除所有 `rangeMode.value === '90d'` 的条件分支，包括：
  - `visibleForecastDays` computed 中的 90d 分支
  - `syncActiveBucket()`、`syncChart()`、`mountChart()`、`disposeChart()` 中与 90d 相关的逻辑
  - `watch(rangeMode, ...)` 中的 90d 分支
  - `watch([tenDayBuckets, activeBucketId], ...)` 整个 watcher（仅服务于 90d）
  - `watch([() => props.cityName, ...], ...)` 中的 90d 分支
- 删除 `tenDayBuckets` computed、`activeBucketId` ref、`activeBucketIndex` computed、`syncActiveBucket`、`syncChart`、`mountChart`、`disposeChart`、`resizeChart`、`handleBucketSelect`、`chartRef`、`chartInstance` 等所有仅服务于 90d 的变量和函数
- 删除 `echarts` import（`import * as echarts from 'echarts'`）
- 删除 `TenDayBucket` 类型定义
- 删除 emit 中的 `'bucket-change'` 事件及其所有调用点
- 删除模板中 `v-if="rangeMode === '90d'"` 的 `seasonal-shell` 整块（旬桶芯片 + ECharts 图表区域）
- 删除 `onMounted` 和 `onBeforeUnmount` 中与 resize/chart 相关的逻辑（若这两个钩子因此变空则一并删除）
- 删除 `.seasonal-shell`、`.bucket-track`、`.bucket-chip`、`.bucket-chart-card`、`.bucket-chart-grid`、`.bucket-chart` 等 CSS 类

### 1.2 WeeklyTemperatureTrendPanel.vue

文件：[src/components/weather/overview/WeeklyTemperatureTrendPanel.vue](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue)

- 删除 `dailyItems90d` prop 定义
- 将传给 `ForecastRangePanel` 的 `:daily-items` binding 从：
  ```
  :daily-items="forecastRangeMode === '90d' ? (props.dailyItems90d?.length ? props.dailyItems90d : props.dailyItems) : props.dailyItems"
  ```
  改为：
  ```
  :daily-items="props.dailyItems"
  ```
- 删除 `ForecastRangePanel` 上的 `@bucket-change="handleBucketChange"` 事件绑定
- 删除 `handleBucketChange` 函数和 `activeBucketId` ref
- 删除 `tenDayBuckets` computed（整个函数，包括内部对 `props.dailyItems` 的引用）
- 删除 `syncActiveBucket` 函数
- 将 `visibleTrendDays` computed 中的 90d 分支删除：
  ```ts
  // 删除这段
  if (forecastRangeMode.value === '90d') {
    return tenDayBuckets.value
  }
  ```
- 将 `trendTitle` computed 中的 90d 分支删除
- 将 `ForecastRangeMode` 类型从 `'7d' | '15d' | '90d'` 改为 `'7d' | '15d'`
- 删除 `watch(forecastRangeMode, ...)` 中处理 `prev === '90d'` 的逻辑（若 watcher 因此变空则一并删除）
- 删除 `watch([..., visibleTrendDays, ..., activeBucketId], ...)` 中的 `syncActiveBucket()` 调用，并从依赖数组中移除 `visibleTrendDays` 和 `activeBucketId`
- 删除 `syncChart` 中所有 `forecastRangeMode.value === '90d'` 的条件分支（activeIndex 相关逻辑）
- 删除模板中 `v-if="forecastRangeMode !== '90d'"` 的条件（直接展示图表，去掉条件判断）

### 1.3 TemperatureTrendView.vue

文件：[src/views/weather/detail/TemperatureTrendView.vue](../src/views/weather/detail/TemperatureTrendView.vue)

- 删除 `dailyItems90d` ref 及其所有赋值点
- 删除 `forecastRangeMode` ref
- 删除 `handleRangeModeChange` 函数（整个函数，包括内部的 `getDailyWeather(cityId, 90)` 调用）
- 删除 `watch` 中对 `forecastRangeMode === '90d'` 的判断分支（即 watch 回调末尾的 90d 数据拉取逻辑）
- 删除传给 `WeeklyTemperatureTrendPanel` 的 `:daily-items-90d` 和 `@range-mode-change` 绑定

---

## 任务 2：修复缺陷 2（清理前端无效的 `days` 参数传递）

文件：[src/service/weather.ts](../src/service/weather.ts)

缺陷 2 的根源是前端 `getDailyWeather` 接受 `days?` 参数并传给后端，但后端 `/weather/daily` 从不读取该参数。由于 90d 功能已在任务 1 中移除，`days` 参数的唯一调用点（`getDailyWeather(cityId, 90)`）已不存在。

需要做的修改：
- 将 `getDailyWeather` 的签名从 `(cityId: string, days?: number)` 改为 `(cityId: string)`
- 删除函数体内的 `...(days !== undefined ? { days } : {})` 展开逻辑，params 仅保留 `{ cityId }`

---

## 任务 3：修复缺陷 3（WeeklyTemperatureTrendPanel.tenDayBuckets 数据源）

此缺陷在任务 1 中已随 `tenDayBuckets` computed 的整体删除而消除，无需额外操作。

---

## 执行顺序

1. [ForecastRangePanel.vue](../src/components/weather/overview/ForecastRangePanel.vue) — 移除 90d 逻辑和 ECharts 依赖
2. [WeeklyTemperatureTrendPanel.vue](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue) — 移除 90d prop、tenDayBuckets、bucket 事件
3. [TemperatureTrendView.vue](../src/views/weather/detail/TemperatureTrendView.vue) — 移除 dailyItems90d、handleRangeModeChange
4. [src/service/weather.ts](../src/service/weather.ts) — 清理 getDailyWeather 的 days 参数

## 验证要点

- `ForecastRangePanel` 的时间范围下拉只剩「7日」和「15日」两个选项
- 切换 7d / 15d 图表正常渲染，无控制台报错
- `WeeklyTemperatureTrendPanel` 不再有 `dailyItems90d` prop，TypeScript 编译无报错
- `getDailyWeather` 调用处无 `days` 参数，Network 请求中不再出现 `days=` query string
- 运行 `npm run build` 无类型错误
