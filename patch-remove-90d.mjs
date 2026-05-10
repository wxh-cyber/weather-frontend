import { readFileSync, writeFileSync } from 'fs'

// ── service/weather.ts ──────────────────────────────────────────────────────
{
  const path = 'src/service/weather.ts'
  let s = readFileSync(path, 'utf8')
  s = s.replace(
    `export const getDailyWeather = (cityId: string, days?: number) => {\n  return http.get<never, WeatherDailyResponse>('/weather/daily', {\n    params: { cityId, ...(days !== undefined ? { days } : {}) },\n  })\n}`,
    `export const getDailyWeather = (cityId: string) => {\n  return http.get<never, WeatherDailyResponse>('/weather/daily', {\n    params: { cityId },\n  })\n}`
  )
  writeFileSync(path, s)
  console.log('weather.ts days_param_removed:', !s.includes('days?: number'))
}

// ── TemperatureTrendView.vue ────────────────────────────────────────────────
{
  const path = 'src/views/weather/detail/TemperatureTrendView.vue'
  let s = readFileSync(path, 'utf8')

  // Remove dailyItems90d ref line
  s = s.replace("const dailyItems90d = ref<WeatherDailyItem[]>([])\n", '')
  // Remove forecastRangeMode ref line
  s = s.replace("const forecastRangeMode = ref<'7d' | '15d' | '90d'>('7d')\n", '')
  // Remove handleRangeModeChange function
  s = s.replace(/\nconst handleRangeModeChange = async \(mode: '7d' \| '15d' \| '90d'\) => \{[\s\S]*?\n\}\n/, '\n')
  // Remove dailyItems90d reset in watch callback
  s = s.replace("    dailyItems90d.value = []\n\n", '')
  // Remove 90d fetch block at end of watch callback
  s = s.replace(/\n    if \(forecastRangeMode\.value === '90d'\) \{[\s\S]*?\n    \}\n  \},/, '\n  },')
  // Remove :daily-items-90d binding
  s = s.replace("      :daily-items-90d=\"dailyItems90d\"\n", '')
  // Remove @range-mode-change binding
  s = s.replace("      @range-mode-change=\"handleRangeModeChange\"\n", '')

  writeFileSync(path, s)
  console.log('TrendView dailyItems90d:', s.includes('dailyItems90d'), '| handleRangeModeChange:', s.includes('handleRangeModeChange'))
}

// ── WeeklyTemperatureTrendPanel.vue ─────────────────────────────────────────
{
  const path = 'src/components/weather/overview/WeeklyTemperatureTrendPanel.vue'
  let s = readFileSync(path, 'utf8')

  // Fix ForecastRangeMode type
  s = s.replace("type ForecastRangeMode = '7d' | '15d' | '90d'", "type ForecastRangeMode = '7d' | '15d'")
  // Remove dailyItems90d prop
  s = s.replace("    dailyItems90d?: WeatherDailyItem[]\n", '')
  // Remove activeBucketId ref
  s = s.replace("const activeBucketId = ref('')\n", '')
  // Remove tenDayBuckets computed block
  s = s.replace(/\nconst tenDayBuckets = computed<DailyTrendItem\[\]>\(\(\) => \{[\s\S]*?return Array\.from\(buckets\.values\(\)\)\.map\(\(\{ dayCount: _dayCount, \.\.\.bucket \}\) => bucket\)\)\n\}\)\n/, '\n')
  // Remove syncActiveBucket function
  s = s.replace(/\nconst syncActiveBucket = \(\) => \{[\s\S]*?\n\}\n/, '\n')
  // Remove handleBucketChange function
  s = s.replace(/\nconst handleBucketChange = \(bucketId: string\) => \{[\s\S]*?\n\}\n/, '\n')
  // Remove 90d branch from visibleTrendDays
  s = s.replace(/\n  if \(forecastRangeMode\.value === '90d'\) \{\n    return tenDayBuckets\.value\n  \}\n/, '\n')
  // Remove 90d branch from trendTitle
  s = s.replace(/\n  if \(forecastRangeMode\.value === '90d'\) \{\n    return `\$\{props\.cityName\} 分旬温度趋势`\n  \}\n/, '\n')
  // Remove forecastItems computed
  s = s.replace(/\nconst forecastItems = computed\(\(\) =>\n  forecastRangeMode\.value === '90d'\n    \? \(props\.dailyItems90d\?\.length \? props\.dailyItems90d : props\.dailyItems\)\n    : props\.dailyItems,\n\)\n/, '\n')
  // Remove 90d watch for forecastRangeMode
  s = s.replace(/\nwatch\(forecastRangeMode, async \(next, prev\) => \{[\s\S]*?\n\}\)\n/, '\n')
  // Remove syncActiveBucket() call from main watch
  s = s.replace('  syncActiveBucket()\n  syncChart()\n})', '  syncChart()\n})')
  // Remove activeBucketId from watch deps array
  s = s.replace(', activeBucketId]', ']')
  // Remove activeIndex from syncChart
  s = s.replace(/\n  const activeIndex = forecastRangeMode\.value === '90d'\n    \? visibleTrendDays\.value\.findIndex\(\(item\) => item\.id === activeBucketId\.value\)\n    : -1\n/, '\n')
  // Simplify average series data (remove 90d conditional)
  s = s.replace(
    /data: visibleTrendDays\.value\.map\(\(item, index\) =>\n            forecastRangeMode\.value === '90d'\n              \? \{\n                  value: item\.average,\n                  itemStyle: index === activeIndex\n                    \? \{\n                        shadowBlur: 24,\n                        shadowColor: 'rgba\(117, 241, 255, 0\.48\)',\n                      \}\n                    : undefined,\n                \}\n              : item\.average,\n          \),/,
    'data: visibleTrendDays.value.map((item) => item.average),'
  )
  // Simplify high series data
  s = s.replace(
    /data: visibleTrendDays\.value\.map\(\(item, index\) =>\n            forecastRangeMode\.value === '90d'\n              \? \{\n                  value: item\.high,\n                  itemStyle: index === activeIndex\n                    \? \{\n                        color: '#ffe2bf',\n                        borderColor: '#ffb76a',\n                        borderWidth: 3,\n                        shadowBlur: 18,\n                        shadowColor: 'rgba\(255, 183, 106, 0\.48\)',\n                      \}\n                    : undefined,\n                \}\n              : item\.high,\n          \),/,
    'data: visibleTrendDays.value.map((item) => item.high),'
  )
  // Simplify low series data
  s = s.replace(
    /data: visibleTrendDays\.value\.map\(\(item, index\) =>\n            forecastRangeMode\.value === '90d'\n              \? \{\n                  value: item\.low,\n                  itemStyle: index === activeIndex\n                    \? \{\n                        color: '#f2fdff',\n                        borderColor: '#43c9ff',\n                        borderWidth: 3,\n                        shadowBlur: 18,\n                        shadowColor: 'rgba\(117, 241, 255, 0\.48\)',\n                      \}\n                    : undefined,\n                \}\n              : item\.low,\n          \),/,
    'data: visibleTrendDays.value.map((item) => item.low),'
  )
  // Remove v-if on chart-card
  s = s.replace("<section v-if=\"forecastRangeMode !== '90d'\" class=\"chart-card\">", '<section class="chart-card">')
  // Remove v-if on trend-actions
  s = s.replace("<div v-if=\"forecastRangeMode !== '90d'\" class=\"trend-actions\">", '<div class="trend-actions">')
  // Fix ForecastRangePanel :daily-items binding
  s = s.replace(
    ":daily-items=\"forecastRangeMode === '90d' ? (props.dailyItems90d?.length ? props.dailyItems90d : props.dailyItems) : props.dailyItems\"",
    ':daily-items="props.dailyItems"'
  )
  // Remove @bucket-change binding
  s = s.replace("      @bucket-change=\"handleBucketChange\"\n", '')

  writeFileSync(path, s)
  console.log('WeeklyPanel dailyItems90d:', s.includes('dailyItems90d'), '| tenDayBuckets:', s.includes('tenDayBuckets'), "| '90d':", s.includes("'90d'"))
}

// ── ForecastRangePanel.vue ──────────────────────────────────────────────────
{
  const path = 'src/components/weather/overview/ForecastRangePanel.vue'
  let s = readFileSync(path, 'utf8')

  // Fix RangeOption type
  s = s.replace("type RangeOption = '7d' | '15d' | '90d'", "type RangeOption = '7d' | '15d'")
  // Remove TenDayBucket type
  s = s.replace(/\ntype TenDayBucket = \{[\s\S]*?\}\n/, '\n')
  // Remove echarts import
  s = s.replace("import * as echarts from 'echarts'\n", '')
  // Remove bucket-change from emit
  s = s.replace("  'bucket-change': [bucketId: string]\n", '')
  // Remove activeBucketId ref
  s = s.replace("const activeBucketId = ref('')\n", '')
  // Remove chartRef and chartInstance
  s = s.replace('const chartRef = ref<HTMLDivElement | null>(null)\n\nlet chartInstance: echarts.ECharts | null = null\n\n', '')
  // Remove 90日 option
  s = s.replace("  { value: '90d', label: '90日' },\n", '')
  // Remove activeBucketIndex computed
  s = s.replace(/\nconst activeBucketIndex = computed\(\(\) => \{[\s\S]*?\}\)\n/, '\n')
  // Remove tenDayBuckets computed
  s = s.replace(/\nconst tenDayBuckets = computed<TenDayBucket\[\]>\(\(\) => \{[\s\S]*?\}\)\n/, '\n')
  // Remove syncActiveBucket
  s = s.replace(/\nconst syncActiveBucket = \(\) => \{[\s\S]*?\}\n/, '\n')
  // Remove syncChart
  s = s.replace(/\nconst syncChart = \(\) => \{[\s\S]*?\}\n/, '\n')
  // Remove mountChart
  s = s.replace(/\nconst mountChart = async \(\) => \{[\s\S]*?\}\n/, '\n')
  // Remove disposeChart
  s = s.replace(/\nconst disposeChart = \(\) => \{[\s\S]*?\}\n/, '\n')
  // Remove resizeChart
  s = s.replace(/\nconst resizeChart = \(\) => \{[\s\S]*?\}\n/, '\n')
  // Remove handleBucketSelect
  s = s.replace(/\nconst handleBucketSelect = \(bucketId: string\) => \{[\s\S]*?\}\n/, '\n')
  // Remove onMounted
  s = s.replace(/\nonMounted\(async \(\) => \{[\s\S]*?\}\)\n/, '\n')
  // Remove onBeforeUnmount
  s = s.replace(/\nonBeforeUnmount\(\(\) => \{[\s\S]*?\}\)\n/, '\n')
  // Remove watch(rangeMode, ...)
  s = s.replace(/\nwatch\(\n  rangeMode,[\s\S]*?\)\n/, '\n')
  // Remove watch([tenDayBuckets, ...])
  s = s.replace(/\nwatch\(\[tenDayBuckets[\s\S]*?\)\n/, '\n')
  // Remove watch([() => props.cityName, ...])
  s = s.replace(/\nwatch\(\[.*?props\.cityName[\s\S]*?\)\n/, '\n')
  // Fix visibleForecastDays - remove 90d branch
  s = s.replace(
    `const visibleForecastDays = computed(() => {\n  if (rangeMode.value === '7d') {\n    return allForecastDays.value.slice(0, 7)\n  }\n\n  if (rangeMode.value === '15d') {\n    return allForecastDays.value.slice(0, 15)\n  }\n\n  const activeBucket = tenDayBuckets.value.find((bucket) => bucket.id === activeBucketId.value)\n  return activeBucket?.days ?? []\n})`,
    `const visibleForecastDays = computed(() => {\n  if (rangeMode.value === '15d') {\n    return allForecastDays.value.slice(0, 15)\n  }\n  return allForecastDays.value.slice(0, 7)\n})`
  )
  // Fix allForecastDays slice
  s = s.replace('.slice(0, 90).map((item, index) => {', '.slice(0, 15).map((item, index) => {')
  // Fix vue imports
  s = s.replace(
    "import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'",
    "import { computed, ref } from 'vue'"
  )
  // Remove seasonal-shell template block
  s = s.replace(/\n    <section\n      v-if="rangeMode === '90d'"\n      class="seasonal-shell"[\s\S]*?<\/section>\n/, '\n')
  // Fix data-testid
  s = s.replace(
    `:data-testid="rangeMode === '90d' ? 'forecast-day-list-90d' : 'forecast-day-list'"`,
    `data-testid="forecast-day-list"`
  )
  // Fix v-model to :value + @change
  s = s.replace(
    '          v-model="rangeMode"',
    '          :value="rangeMode"\n          @change="handleRangeChange(($event.target as HTMLSelectElement).value as RangeOption)"'
  )
  // Add handleRangeChange before formatRouteDate
  s = s.replace(
    'const formatRouteDate',
    `const handleRangeChange = (next: RangeOption) => {\n  rangeMode.value = next\n  emit('range-change', next)\n}\n\nconst formatRouteDate`
  )

  writeFileSync(path, s)
  console.log("ForecastPanel '90d':", s.includes("'90d'"), '| tenDayBuckets:', s.includes('tenDayBuckets'), '| echarts:', s.includes('echarts'))
}
