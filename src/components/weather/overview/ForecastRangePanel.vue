<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WeatherDailyItem } from '@/service/weather'
import { getWeatherIcon, type WeatherIconKey } from '@/utils/weather/weatherIconMap'

type RangeOption = '7d' | '15d'

type DailyForecastItem = {
  id: string
  date: Date
  monthLabel: string
  dateLabel: string
  relationLabel: string
  weekdayLabel: string
  iconKey: WeatherIconKey
  high: number
  low: number
}

const props = withDefaults(
  defineProps<{
    cityName?: string
    temperature?: string
    dailyItems?: WeatherDailyItem[]
    iconOnly?: boolean
  }>(),
  {
    cityName: '默认城市',
    temperature: '18°C',
    iconOnly: false,
  },
)

const emit = defineEmits<{
  'range-change': [rangeMode: RangeOption]
  'date-select': [date: string]
}>()

const rangeMode = ref<RangeOption>('7d')
const rangeOptions: ReadonlyArray<{
  value: RangeOption
  label: string
}> = [
  { value: '7d', label: '7日' },
  { value: '15d', label: '15日' },
]

const weekdayLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const parseTemperature = (value?: string) => {
  const parsed = Number.parseFloat(value ?? '')
  return Number.isFinite(parsed) ? parsed : 0
}

const resolveRelationLabel = (offset: number, date: Date) => {
  if (offset === -1) return '昨天'
  if (offset === 0) return '今天'
  if (offset === 1) return '明天'
  return weekdayLabels[date.getDay()] ?? '周一'
}

const resolveIconKey = (text: string): WeatherIconKey => {
  if (text.includes('雨')) return 'rainy'
  if (text.includes('雪')) return 'snowy'
  if (text.includes('晴')) return 'sunny'
  if (text.includes('云')) return 'partly-cloudy'
  if (text.includes('阴')) return 'cloudy'
  return 'unknown'
}

const allForecastDays = computed<DailyForecastItem[]>(() => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  return (props.dailyItems ?? []).slice(0, 15).map((item, index) => {
    const date = new Date(`${item.date}T00:00:00`)

    return {
      id: item.date,
      date,
      monthLabel: `${date.getMonth() + 1}月`,
      dateLabel: `${date.getDate()}日`,
      relationLabel: resolveRelationLabel(index, date),
      weekdayLabel: weekdayLabels[date.getDay()] ?? '周一',
      iconKey: resolveIconKey(item.weatherText),
      high: parseTemperature(item.temperatureMax),
      low: parseTemperature(item.temperatureMin),
    }
  })
})

const visibleForecastDays = computed(() => {
  if (rangeMode.value === '15d') {
    return allForecastDays.value.slice(0, 15)
  }
  return allForecastDays.value.slice(0, 7)
})

const handleRangeChange = (next: RangeOption) => {
  rangeMode.value = next
  emit('range-change', next)
}

const formatRouteDate = (date: Date) => {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

const handleDateSelect = (item: DailyForecastItem) => {
  emit('date-select', formatRouteDate(item.date))
}
</script>

<template>
  <section class="forecast-panel">
    <header class="forecast-head">
      <div>
        <p class="forecast-kicker">CLIMATE RANGE TERMINAL</p>
        <h3>分段天气列表</h3>
        <p class="forecast-note">切换不同时间窗口后，列表与气温节点会同步刷新，维持统一的赛博观测界面。</p>
      </div>

      <label class="range-select-shell">
        <span class="range-label">时间范围</span>
        <select
          :value="rangeMode"
          @change="handleRangeChange(($event.target as HTMLSelectElement).value as RangeOption)"
          class="range-select"
          aria-label="天气时间范围"
          data-testid="forecast-range-select"
        >
          <option
            v-for="item in rangeOptions"
            :key="item.value"
            :value="item.value"
          >
            {{ item.label }}
          </option>
        </select>
      </label>
    </header>

    <section
      v-if="visibleForecastDays.length"
      class="forecast-list"
      data-testid="forecast-day-list"
    >
      <article
        v-for="item in visibleForecastDays"
        :key="item.id"
        class="forecast-row"
        :class="{ 'forecast-row--icon-only': props.iconOnly }"
        role="button"
        tabindex="0"
        :aria-label="`查看${item.monthLabel}${item.dateLabel}${item.relationLabel}单日天气`"
        @click="handleDateSelect(item)"
        @keydown.enter.prevent="handleDateSelect(item)"
        @keydown.space.prevent="handleDateSelect(item)"
      >
        <div v-if="!props.iconOnly" class="forecast-date">
          <span class="forecast-month">{{ item.monthLabel }}</span>
          <span class="forecast-date-line">
            <strong class="forecast-day">{{ item.dateLabel }}</strong>
            <span class="forecast-relation">{{ item.relationLabel }}</span>
          </span>
        </div>

        <div class="forecast-icon">
          <img
            :src="getWeatherIcon(item.iconKey).src"
            :alt="getWeatherIcon(item.iconKey).alt"
          />
        </div>

        <div v-if="!props.iconOnly" class="forecast-temp">
          <span class="forecast-temp-high">{{ item.high.toFixed(1) }}°</span>
          <span class="forecast-temp-divider">/</span>
          <span class="forecast-temp-low">{{ item.low.toFixed(1) }}°</span>
        </div>
      </article>
    </section>
    <div v-else class="forecast-empty" data-testid="forecast-day-list-empty">
      暂无后端分段天气数据
    </div>
  </section>
</template>

<style scoped>
.forecast-panel {
  display: grid;
  gap: 18px;
  margin-top: 6px;
  padding: 22px;
  border-radius: 24px;
  border: 1px solid rgba(117, 241, 255, 0.18);
  background:
    radial-gradient(circle at top right, rgba(117, 241, 255, 0.08), transparent 28%),
    linear-gradient(150deg, rgba(7, 22, 52, 0.92), rgba(3, 11, 28, 0.96));
  box-shadow:
    inset 0 1px 0 rgba(205, 251, 255, 0.08),
    inset 0 0 24px rgba(117, 241, 255, 0.08),
    0 18px 42px rgba(0, 0, 0, 0.22);
}

.forecast-head {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  align-items: flex-start;
  flex-wrap: wrap;
}

.forecast-kicker {
  margin: 0 0 8px;
  color: rgba(117, 241, 255, 0.72);
  letter-spacing: 0.28em;
  font-size: 11px;
}

.forecast-head h3 {
  margin: 0;
  font-size: 28px;
  color: #effcff;
  text-shadow:
    0 0 12px rgba(117, 241, 255, 0.32),
    0 0 20px rgba(82, 129, 255, 0.12);
}

.forecast-note {
  margin: 10px 0 0;
  color: rgba(208, 240, 255, 0.72);
  max-width: 560px;
  line-height: 1.7;
}

.range-select-shell {
  display: inline-grid;
  gap: 8px;
}

.range-label {
  color: rgba(160, 231, 255, 0.76);
  font-size: 11px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}

.range-select {
  min-width: 124px;
  padding: 10px 38px 10px 14px;
  border-radius: 14px;
  border: 1px solid rgba(117, 241, 255, 0.28);
  background:
    linear-gradient(135deg, rgba(10, 30, 68, 0.94), rgba(4, 14, 34, 0.96)),
    rgba(3, 13, 32, 0.92);
  color: #effcff;
  box-shadow:
    inset 0 0 16px rgba(117, 241, 255, 0.08),
    0 0 20px rgba(117, 241, 255, 0.08);
  outline: none;
  appearance: none;
  background-image:
    linear-gradient(135deg, rgba(10, 30, 68, 0.94), rgba(4, 14, 34, 0.96)),
    linear-gradient(45deg, transparent 50%, rgba(117, 241, 255, 0.92) 50%),
    linear-gradient(135deg, rgba(117, 241, 255, 0.92) 50%, transparent 50%);
  background-repeat: no-repeat;
  background-size:
    100% 100%,
    8px 8px,
    8px 8px;
  background-position:
    0 0,
    calc(100% - 22px) calc(50% - 2px),
    calc(100% - 16px) calc(50% - 2px);
}

.bucket-track::-webkit-scrollbar {
  display: none;
}

.bucket-chip:hover {
  color: #f4feff;
  border-color: rgba(117, 241, 255, 0.42);
  transform: translateY(-1px);
  box-shadow: 0 0 14px rgba(117, 241, 255, 0.14);
}

.bucket-chip.is-active {
  background:
    linear-gradient(135deg, rgba(85, 230, 255, 0.26), rgba(128, 84, 255, 0.18)),
    rgba(7, 28, 62, 0.92);
  border-color: rgba(148, 245, 255, 0.62);
  color: #f4feff;
  box-shadow:
    inset 0 0 14px rgba(117, 241, 255, 0.18),
    0 0 18px rgba(117, 241, 255, 0.16);
}

.bucket-chart-grid,
.forecast-list {
  display: grid;
  gap: 10px;
}

.forecast-empty {
  padding: 18px;
  border-radius: 18px;
  border: 1px solid rgba(117, 241, 255, 0.18);
  background: rgba(6, 24, 52, 0.66);
  color: rgba(203, 238, 250, 0.74);
}

.forecast-row {
  display: grid;
  grid-template-columns: minmax(0, 190px) 72px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 18px;
  border: 1px solid rgba(117, 241, 255, 0.18);
  background:
    linear-gradient(140deg, rgba(9, 26, 58, 0.74), rgba(4, 14, 32, 0.82));
  box-shadow:
    inset 0 0 14px rgba(117, 241, 255, 0.06),
    0 12px 24px rgba(0, 0, 0, 0.16);
  cursor: pointer;
  outline: none;
  transition:
    transform var(--cyber-ease),
    border-color var(--cyber-ease),
    box-shadow var(--cyber-ease),
    background var(--cyber-ease);
}

.forecast-row--icon-only {
  grid-template-columns: 1fr;
  justify-items: center;
  min-height: 86px;
  padding: 14px 12px;
}

.forecast-row:hover,
.forecast-row:focus-visible {
  transform: translateY(-2px);
  border-color: rgba(117, 241, 255, 0.38);
  background:
    linear-gradient(140deg, rgba(15, 42, 82, 0.86), rgba(5, 18, 40, 0.9));
  box-shadow:
    inset 0 0 18px rgba(117, 241, 255, 0.1),
    0 16px 30px rgba(0, 0, 0, 0.2),
    0 0 18px rgba(117, 241, 255, 0.12);
}

.forecast-date {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.forecast-month,
.forecast-relation {
  color: rgba(182, 227, 242, 0.68);
  font-size: 12px;
  letter-spacing: 0.08em;
}

.forecast-month {
  flex: 0 0 auto;
}

.forecast-date-line {
  display: inline-flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.forecast-day {
  color: #f3fdff;
  font-size: 20px;
  line-height: 1;
}

.forecast-relation {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(117, 241, 255, 0.18);
  background: rgba(4, 18, 42, 0.56);
  white-space: nowrap;
}

.forecast-icon {
  display: flex;
  align-items: center;
  justify-content: center;
}

.forecast-icon img {
  width: 40px;
  height: 40px;
  object-fit: contain;
  filter: drop-shadow(0 0 8px rgba(117, 241, 255, 0.52));
}

.forecast-row--icon-only .forecast-icon img {
  width: 44px;
  height: 44px;
}

.forecast-temp {
  justify-self: end;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
  font-weight: 700;
}

.forecast-temp-high {
  color: #ffbe7a;
  text-shadow: 0 0 10px rgba(255, 183, 106, 0.22);
}

.forecast-temp-divider {
  color: rgba(196, 241, 255, 0.36);
}

.forecast-temp-low {
  color: #8fe8ff;
  text-shadow: 0 0 10px rgba(117, 241, 255, 0.22);
}

@media (max-width: 760px) {
  .forecast-row:not(.forecast-row--icon-only) {
    grid-template-columns: 1fr;
    justify-items: start;
  }

  .forecast-date {
    width: 100%;
  }

  .forecast-temp {
    justify-self: start;
  }
}
</style>
