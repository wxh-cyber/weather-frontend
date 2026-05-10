# Bug Report: 温度趋势页 90d 模式问题

**日期：** 2026-05-10  
**分支：** no-map  
**涉及文件：**
- [src/views/weather/detail/TemperatureTrendView.vue](../src/views/weather/detail/TemperatureTrendView.vue)
- [src/components/weather/overview/WeeklyTemperatureTrendPanel.vue](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue)
- [src/components/weather/overview/ForecastRangePanel.vue](../src/components/weather/overview/ForecastRangePanel.vue)

---

## Bug 1 — 90d 模式下分旬折线图只显示约 3 个旬，而非跨越三个月的 9 个旬

### 现象

切换到 90 日模式后，`ForecastRangePanel` 内部的 `.bucket-chart-card` 折线图 x 轴只有约 3 个旬桶（当月的上中下旬），而非预期的 9 个旬桶（跨越三个月）。旬桶芯片数量同样只有约 3 个。

### 根本原因：时序竞争 + 数据源传递错误

数据流路径如下：

```
TemperatureTrendView
  dailyItems      (7d/15d, 已加载)
  dailyItems90d   (90d, 懒加载)
    ↓ props
WeeklyTemperatureTrendPanel
  forecastRangeMode (内部 ref)
    ↓ :daily-items="forecastRangeMode === '90d' ? (props.dailyItems90d ?? props.dailyItems) : props.dailyItems"
ForecastRangePanel
  rangeMode (内部 ref, 由 <select v-model> 直接驱动)
  tenDayBuckets ← allForecastDays ← props.dailyItems
```

**问题一：双重状态 + 事件链时序**

`ForecastRangePanel` 的 `rangeMode` 是内部 ref，由 `<select v-model>` 直接驱动，不受父组件控制。用户点击 90d 时的事件链：

1. `ForecastRangePanel.rangeMode` 立即变为 `'90d'`
2. emit `range-change` → `WeeklyTemperatureTrendPanel.handleRangeChange` → 更新 `forecastRangeMode` → emit `range-mode-change`
3. `TemperatureTrendView.handleRangeModeChange` 开始异步 fetch 90d 数据

步骤 1 和步骤 3 之间存在时序差：`ForecastRangePanel` 已经进入 90d 模式并尝试渲染，但此时 `props.dailyItems90d` 仍为空数组（fetch 尚未完成）。`WeeklyTemperatureTrendPanel` 的 fallback 逻辑 `props.dailyItems90d ?? props.dailyItems` 中，空数组 `[]` 是 truthy，`??` 不会触发 fallback，因此传给 `ForecastRangePanel` 的是空数组，`tenDayBuckets` 为空，图表无数据。

**问题二：`??` 运算符对空数组无效**

[WeeklyTemperatureTrendPanel.vue:484](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue#L484)：

```ts
:daily-items="forecastRangeMode === '90d' ? (props.dailyItems90d ?? props.dailyItems) : props.dailyItems"
```

`props.dailyItems90d` 初始值为 `undefined`（props 未传时），但 `TemperatureTrendView` 始终传入 `dailyItems90d` ref，其初始值为 `[]`（空数组）。空数组是 truthy，`??` 只对 `null`/`undefined` 生效，所以 fallback 到 `props.dailyItems` 的逻辑永远不会触发。fetch 完成前，`ForecastRangePanel` 收到的是空数组。

**问题三：fetch 完成后图表不重新渲染**

fetch 完成后 `dailyItems90d` 更新，`WeeklyTemperatureTrendPanel` 重新传正确数据给 `ForecastRangePanel`。`ForecastRangePanel` 的 watch（line 365）监听了 `props.dailyItems` 变化，会调用 `mountChart()`。但 `mountChart` 内部检查 `rangeMode.value !== '90d'` 才 return，此时 `rangeMode` 已经是 `'90d'`，所以会重新 init chart。

**然而**，`mountChart` 调用 `syncChart`，`syncChart` 调用 `chartInstance.setOption`，此时 `tenDayBuckets` 依赖 `allForecastDays` 依赖 `props.dailyItems`。如果 `props.dailyItems` 此时已经是 90d 数据（90 条），则图表会正确渲染 9 个旬桶。

**实际结论**：图表最终会在 fetch 完成后正确渲染，但存在一个短暂的空白期。如果 fetch 很快（缓存命中），用户可能看不到问题；如果 fetch 慢，用户会看到空图表或只有当月旬桶的图表。

**更深层问题**：`ForecastRangePanel` 内部的 `rangeMode` 与 `WeeklyTemperatureTrendPanel` 的 `forecastRangeMode` 是两份独立状态，通过事件链同步，存在状态不一致窗口。

---

## Bug 2 — 从 90d 切回 7d 后，上方 ECharts 图表不显示

### 现象

在 90d 模式下切回 7d（或 15d），`WeeklyTemperatureTrendPanel` 的上方 `.chart-card` 区域重新出现，但图表为空白，没有任何数据渲染。

### 根本原因：`chartInstance` 未在模式切换时正确重建

**生命周期分析：**

1. 组件挂载时，`onMounted` 调用 `mountChart()`，`chartInstance` 被初始化，图表正常显示。

2. 切换到 90d 时，`v-if="forecastRangeMode !== '90d'"` 使 `.chart-card` 从 DOM 中移除，`chartRef.value` 变为 `null`。**但 `chartInstance` 没有被 dispose，也没有被置为 `null`。**

   [WeeklyTemperatureTrendPanel.vue:462](../src/components/weather/overview/WeeklyTemperatureTrendPanel.vue#L462) 的 `v-if` 移除 DOM 节点时，ECharts 实例持有的 DOM 引用已失效，但 `chartInstance` 变量仍然指向这个失效的实例。

3. 切回 7d 时，`chart-card` 重新挂载，`chartRef.value` 指向新的 DOM 节点。此时 watch（line 417）触发：

   ```ts
   watch([..., forecastRangeMode, ...], () => {
     syncActiveBucket()
     syncChart()  // ← 只调用 syncChart，不调用 mountChart
   })
   ```

4. `syncChart` 第一行：

   ```ts
   const syncChart = () => {
     if (!chartInstance) { return }  // ← chartInstance 不为 null，跳过 return
     ...
     chartInstance.setOption(...)  // ← 在失效的实例上调用，静默失败
   }
   ```

   `chartInstance` 不为 `null`（它是切换到 90d 之前初始化的实例），所以 `if (!chartInstance)` 不触发 return。但这个实例绑定的 DOM 节点已经被 `v-if` 移除，`setOption` 调用在失效实例上静默失败，图表不渲染。

**关键缺失：** 当 `forecastRangeMode` 从 `'90d'` 切回非 90d 时，没有逻辑重新调用 `mountChart()`（dispose 旧实例 + 在新 DOM 节点上 init 新实例）。`onMounted` 只在组件首次挂载时执行一次，不会因为 `v-if` 的 DOM 移除/重建而再次触发（`WeeklyTemperatureTrendPanel` 本身没有被销毁重建，只是内部的 `chart-card` section 被 `v-if` 控制）。

---

## 两个 Bug 的关联

两个 Bug 共享同一个底层设计问题：**`WeeklyTemperatureTrendPanel` 的 `chartInstance` 生命周期与 `v-if` 控制的 DOM 节点生命周期不同步。**

- Bug 1 的时序问题可以通过在 `TemperatureTrendView` 层面提前 fetch（或在 `WeeklyTemperatureTrendPanel` 内部管理 fetch）来解决。
- Bug 2 需要在 `forecastRangeMode` 从 `'90d'` 切回时，重新调用 `mountChart()`（在 `nextTick` 之后，等待 `v-if` 重新挂载 DOM）。

---

## 修复方向（供参考，不在本报告范围内实施）

**Bug 2 修复：** 在 `WeeklyTemperatureTrendPanel` 的 watch 中，当 `forecastRangeMode` 从 `'90d'` 切换到其他模式时，调用 `mountChart()`：

```ts
watch(forecastRangeMode, async (next, prev) => {
  if (prev === '90d' && next !== '90d') {
    await mountChart()  // 等待 v-if 重新挂载 DOM 后重建 chartInstance
  }
})
```

**Bug 1 修复：** 将 90d 数据的 fetch 提前到用户切换之前（预加载），或在 `WeeklyTemperatureTrendPanel` 内部用 `watch(props.dailyItems90d)` 在数据到达时主动触发 `ForecastRangePanel` 的重渲染，而不依赖 `??` fallback 逻辑。
