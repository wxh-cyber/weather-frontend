# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server (proxies /api → http://localhost:3000)
npm run build        # Type-check + build for production
npm run type-check   # Run vue-tsc type checking only
npm run test:unit    # Run all Vitest unit tests
npm run test:e2e     # Run Playwright end-to-end tests
npm run format       # Format source files with oxfmt
```

Run a single test file:
```bash
npx vitest run src/views/__tests__/Login.spec.ts
```

Run tests matching a description pattern:
```bash
npx vitest run --reporter=verbose -t "shows unregistered"
```

## Architecture

**Stack:** Vue 3 (Composition API + `<script setup>`), Vue Router 5, Pinia, Element Plus, Axios, Vite, TypeScript, Vitest.

**Layer separation:**
- `src/service/` — raw API calls via the shared `http` client (`http.ts`). Each file exports typed request functions and response interfaces (e.g. `auth.ts`, `city.ts`, `weather.ts`).
- `src/store/` — Pinia stores that own reactive state. Stores call service functions and also sync to/from `localStorage` via a `syncFromStorage()` action called once on startup in `main.ts`.
- `src/views/` — page-level components mapped 1:1 with routes.
- `src/components/` — reusable sub-components, grouped by feature (`weather/`, `List/`).
- `src/layout/` — app shell components (`AppLayout.vue`, `AppTopNav.vue`, `CyberCursorOverlay.vue`).

**HTTP client (`src/service/http.ts`):**
- Base URL is `/api` (dev-proxied to `localhost:3000`).
- Request interceptor injects `Authorization: Bearer <token>` from `authStore` (or localStorage fallback for SSR-safe calls).
- Response interceptor unwraps `response.data`, and on 401 clears auth state and redirects to `/login?reason=expired&redirect=<current-path>`.

**Auth flow:**
- `authStore` (`src/store/auth.ts`) is the source of truth. Token + user profile are persisted in `localStorage` under `auth_token` / `auth_user`.
- Route guard in `src/router/index.ts` reads localStorage directly (avoids Pinia before it's ready) and redirects to `/login?reason=unauthorized&redirect=<path>` for routes with `meta.requiresAuth: true`.
- Currently only `/login-list` requires auth.
- `authStore` dispatches `auth-user-updated` DOM events on `setAuth`, `clearAuth`, and `updateUserProfile` so that non-reactive code (e.g. `AppTopNav`) can respond to auth changes without direct store coupling.

**Route `meta.navVariant`** controls which navigation style the layout renders: `'start'` (landing/auth pages) or `'home'` (main app pages).

**City detail routing (nested):** `/weather/:cityName` maps to `CityDetail.vue` (layout shell) with three child routes on the `no-map` branch:
- `''` → `CityOverviewView.vue` (named `city-detail`) — weather overview with city tabs
- `temperature-trend` → `TemperatureTrendView.vue` (named `city-temperature-trend`)
- `daily-weather` → `DailyWeatherView.vue` (named `city-daily-weather`)

`CityDetail.vue` loads city data and passes it to `WeatherPageShell.vue`; the child views read `route.params.cityName` and call `cityStore.ensureCitiesLoaded()` independently. Navigation between cities uses `router.push({ name: 'city-detail', params: { cityName } })`. The `/weather` route redirects to the first city in `localStorage` via `resolveWeatherEntryRoute()`.

**`useWeatherDetailPage` composable** (`src/composables/useWeatherDetailPage.ts`) — shared logic for all weather detail views. Accepts a `navRouteMap` mapping nav keys (`overview`, `temperature-trend`, `daily-weather`) to route names, and returns `selectedCity`, `activeNavKey`, `handleCitySelect`, `handleNavSelect`, and `submitSearch`. Calls `cityStore.ensureCitiesLoaded({ requireWeatherBundle: true })` on mount.

**Temperature trend 90-day mode** (`src/views/weather/detail/TemperatureTrendView.vue`):
- Maintains two separate data refs: `dailyItems` (7d/15d, no `days` param) and `dailyItems90d` (90d, fetched with `days: 90`).
- `handleRangeModeChange` is called when `WeeklyTemperatureTrendPanel` emits `range-mode-change`; it fetches 90d data on first switch and caches it — no re-fetch on subsequent mode switches or bucket changes.
- City switches clear both caches and re-fetch both.
- `getDailyWeather(cityId, days?)` in `src/service/weather.ts` omits the `days` param entirely when not provided (backward-compatible).

**City backgrounds & weather overlays:**
- `src/utils/cityBackgrounds.ts` — eagerly imports all `src/assets/cities/*.{png,jpg,webp}` at build time. File names must follow the pattern `城市名（昼|昏|夜）.ext` to be parsed. `resolveCityBackground(cityName)` returns the correct image URL for the current time of day (day: 07:00–18:00, dusk: 05:00–07:00 & 18:00–20:00, night: otherwise).
- `src/utils/weatherOverlays.ts` — maps Chinese weather text (e.g. `晴`, `阵雨`, `雷阵雨`) to overlay kinds. Showers and thunder-showers cycle between rain and sunny phases on a 10-second period; lightning flashes fire at fixed time windows within the rain phase.
- Both utilities are consumed by `WeatherPageShell.vue`, which renders the dynamic background image + CSS particle effects (rain drops / snowflakes).

**`cityStore` localStorage key** is `city_list`. On startup, `syncFromStorage()` strips legacy default city data (hardcoded sentinel check). The first element of the cities array is treated as the default city throughout the app.

**Testing patterns:**
- Unit tests use `@vue/test-utils` with `mount()` + Element Plus component stubs.
- `vue-router` and service modules are fully mocked with `vi.mock()`.
- `vi.hoisted()` is used for mocks that must be hoisted before module evaluation (router, ElMessage, etc.).
- Tests are colocated in `__tests__/` directories next to the code they test.
- ECharts must be mocked via `vi.hoisted` before module evaluation; see any existing `*.spec.ts` in `src/components/weather/__tests__/overview/` for the pattern.

## `no-map` branch constraints

The active branch removes the weather map from city detail pages but keeps the source files for future restoration. When working on this branch:

- Do not re-introduce the `city-weather-map` route or add `'weather-map'` to `WeatherDetailNavKey`.
- Do not modify `WeatherMapPanel.vue` or `WeatherMapExplorer.vue`.
- The `<WeatherMapPanel v-if="false" .../>` in `WeatherCityOverview.vue` is intentional — do not remove it or the `v-if="false"`.

## Known technical debt (do not fix without an explicit task)

1. No `weatherStore` — weather data is fetched independently in each view with no shared cache.
2. `authStore.isLogedIn` getter has a typo (missing `g`); all call sites use the misspelled name.
3. Route guard reads `localStorage` directly instead of using Pinia (workaround comment says Pinia isn't ready, but it is).
4. `cityBackgrounds.ts` uses `{ eager: true }` glob import — bundle grows with each new city image.
5. `useWeatherDetailPage` couples to `AppLayout` via `inject`; cannot be used or tested outside the layout tree.
