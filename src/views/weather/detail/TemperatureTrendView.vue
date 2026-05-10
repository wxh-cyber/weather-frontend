<script setup lang="ts">
import { inject, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import WeeklyTemperatureTrendPanel from '@/components/weather/overview/WeeklyTemperatureTrendPanel.vue'
import { useWeatherDetailPage, weatherDetailNavItems } from '@/composables/useWeatherDetailPage'
import WeatherDetailHeader from '@/components/weather/shell/WeatherDetailHeader.vue'
import WeatherCityTabs from '@/components/weather/shell/WeatherCityTabs.vue'
import { getDailyWeather, type WeatherDailyItem } from '@/service/weather'
import { weatherSearchSubmitKey, type WeatherSearchSubmitHandler } from '@/layout/helpers/weatherSearch'

const weatherSearchSubmit = inject<WeatherSearchSubmitHandler | undefined>(weatherSearchSubmitKey, undefined)
const router = useRouter()
const dailyItems = ref<WeatherDailyItem[]>([])
const dailyItems90d = ref<WeatherDailyItem[]>([])
const forecastRangeMode = ref<'7d' | '15d' | '90d'>('7d')

const {
  cityStore,
  selectedCity,
  searchKeyword,
  activeNavKey,
  handleCitySelect,
  handleNavSelect,
  submitSearch,
} = useWeatherDetailPage({
  activeRouteName: 'city-temperature-trend',
  citySelectRouteName: 'city-temperature-trend',
  navRouteMap: {
    overview: 'city-detail',
    'temperature-trend': 'city-temperature-trend',
    'daily-weather': 'city-daily-weather',
  },
  weatherSearchSubmit,
})

const handleTrendDateSelect = (date: string) => {
  if (!selectedCity.value?.cityName) {
    return
  }

  void router.push({
    name: 'city-daily-weather',
    params: { cityName: selectedCity.value.cityName },
    query: { date },
  })
}

const handleRangeModeChange = async (mode: '7d' | '15d' | '90d') => {
  forecastRangeMode.value = mode

  if (mode !== '90d' || !selectedCity.value?.cityId) {
    return
  }

  if (dailyItems90d.value.length > 0) {
    return
  }

  try {
    const response = await getDailyWeather(selectedCity.value.cityId, 90)
    dailyItems90d.value = response.data.items
  } catch {
    dailyItems90d.value = selectedCity.value?.weather?.daily.items ?? []
  }
}

const applyBundledDailyItems = () => {
  dailyItems.value = selectedCity.value?.weather?.daily.items ?? []
}

watch(
  () => ({
    cityId: selectedCity.value?.cityId,
    dailyItems: selectedCity.value?.weather?.daily.items,
  }),
  async ({ cityId }) => {
    applyBundledDailyItems()
    dailyItems90d.value = []

    if (!cityId) {
      return
    }

    try {
      const response = await getDailyWeather(cityId)
      dailyItems.value = response.data.items
    } catch {
      applyBundledDailyItems()
    }

    if (forecastRangeMode.value === '90d') {
      try {
        const response = await getDailyWeather(cityId, 90)
        dailyItems90d.value = response.data.items
      } catch {
        dailyItems90d.value = selectedCity.value?.weather?.daily.items ?? []
      }
    }
  },
  { immediate: true },
)
</script>

<template>
  <section v-if="selectedCity" class="trend-view">
    <WeatherDetailHeader
      :nav-items="weatherDetailNavItems"
      :active-nav-key="activeNavKey"
      :initial-search-keyword="searchKeyword"
      @nav-select="handleNavSelect"
      @search-submit="submitSearch"
    />

    <WeatherCityTabs
      :cities="cityStore.cities"
      :default-city-name="cityStore.cities[0]?.cityName ?? ''"
      :selected-city-name="selectedCity.cityName"
      @select="handleCitySelect"
    />

    <WeeklyTemperatureTrendPanel
      :city-name="selectedCity.cityName"
      :temperature="selectedCity.temperature"
      :daily-items="forecastRangeMode === '90d' ? dailyItems90d : dailyItems"
      :daily-items-90d="dailyItems90d"
      @date-select="handleTrendDateSelect"
      @range-mode-change="handleRangeModeChange"
    />
  </section>
</template>

<style scoped>
.trend-view {
  display: grid;
  gap: 14px;
  min-width: 0;
}
</style>
