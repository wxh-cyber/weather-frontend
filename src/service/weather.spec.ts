import { describe, expect, it, vi } from 'vitest'
import {
  getCurrentWeather,
  getDailyWeather,
  getDailyWeatherDetail,
  getHourlyWeather,
  getReverseGeocode,
} from './weather'
import http from './http'

vi.mock('./http', () => ({
  default: {
    get: vi.fn(),
  },
}))

const mockedHttp = http as unknown as {
  get: ReturnType<typeof vi.fn>
}

describe('weather service', () => {
  it('getReverseGeocode passes lat and lng as params', async () => {
    mockedHttp.get.mockResolvedValue({ code: 0, message: 'ok', data: {} })

    await getReverseGeocode(23.1, 113.3)

    expect(mockedHttp.get).toHaveBeenCalledWith('/weather/reverse-geocode', {
      params: { lat: 23.1, lng: 113.3 },
    })
  })

  it('getCurrentWeather passes cityId as param', async () => {
    mockedHttp.get.mockResolvedValue({ code: 0, message: 'ok', data: {} })

    await getCurrentWeather('city-001')

    expect(mockedHttp.get).toHaveBeenCalledWith('/weather/current', {
      params: { cityId: 'city-001' },
    })
  })

  it('getHourlyWeather passes cityId as param', async () => {
    mockedHttp.get.mockResolvedValue({ code: 0, message: 'ok', data: {} })

    await getHourlyWeather('city-001')

    expect(mockedHttp.get).toHaveBeenCalledWith('/weather/hourly', {
      params: { cityId: 'city-001' },
    })
  })

  it('getDailyWeather passes cityId as param without days when days is not provided', async () => {
    mockedHttp.get.mockResolvedValue({ code: 0, message: 'ok', data: {} })

    await getDailyWeather('city-001')

    expect(mockedHttp.get).toHaveBeenCalledWith('/weather/daily', {
      params: { cityId: 'city-001' },
    })
  })

  it('getDailyWeather passes cityId and days when days is provided', async () => {
    mockedHttp.get.mockResolvedValue({ code: 0, message: 'ok', data: {} })

    await getDailyWeather('city-001', 90)

    expect(mockedHttp.get).toHaveBeenCalledWith('/weather/daily', {
      params: { cityId: 'city-001', days: 90 },
    })
  })

  it('getDailyWeatherDetail passes cityId as param', async () => {
    mockedHttp.get.mockResolvedValue({ code: 0, message: 'ok', data: {} })

    await getDailyWeatherDetail('city-001')

    expect(mockedHttp.get).toHaveBeenCalledWith('/weather/daily-detail', {
      params: { cityId: 'city-001' },
    })
  })
})
