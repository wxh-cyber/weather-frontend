# no-map 分支改动记录

**日期：** 2026-05-10
**分支：** no-map（从 main 派生）
**改动人：** Claude Code

---

## 改动目标

从城市详情页彻底移除天气地图功能入口，隐藏风场扫描按钮，并调整相关布局样式，使页面与已删除功能保持视觉一致。

---

## 第一阶段：路由、导航、按钮删除

### 1. `src/composables/useWeatherDetailPage.ts`

- `WeatherDetailNavKey` 联合类型移除 `'weather-map'` 成员（收窄为 3 个）
- `weatherDetailNavItems` 数组移除 `{ key: 'weather-map', label: '天气地图' }` 项（长度从 4 变为 3）
- `NavRouteMap` 类型随之自动收窄，无需单独修改

### 2. `src/router/index.ts`

- 删除 `import CityWeatherMapView from '../views/weather/map/CityWeatherMapView.vue'`
- 删除 `city-weather-map` 子路由对象（`path: 'map'`）
- `/weather/:cityName/map` 路径由通配符路由 `/:pathMatch(.*)*` 兜底，重定向至 `/weather`
- 城市详情嵌套路由子路由数量从 4 个减为 3 个

### 3. `navRouteMap` 同步清理（4 个视图文件）

以下文件各删除 `'weather-map': 'city-weather-map'` 键值对：

| 文件 | 改动 |
|------|------|
| `src/views/weather/detail/CityOverviewView.vue` | navRouteMap 中删除 1 行 |
| `src/views/weather/detail/TemperatureTrendView.vue` | navRouteMap 中删除 1 行 |
| `src/views/weather/detail/DailyWeatherView.vue` | navRouteMap 中删除 1 行 |
| `src/views/weather/map/CityWeatherMapView.vue` | navRouteMap 中删除 1 行 |

`CityWeatherMapView.vue` 文件本身保留，仅清理 navRouteMap 键。`activeRouteName`/`citySelectRouteName` 仍引用 `'city-weather-map'` 字符串，属于组件自身标识，不影响功能。

### 4. `src/components/weather/overview/HourlyForecastPanel.vue`（模板）

- 删除"风场扫描" `<button>` 元素（3 行）
- `chip-dock` 容器内剩余 2 个按钮："概览"、"温度轨迹"

---

## 第二阶段：样式调整

### 5. `src/components/weather/overview/WeatherCityOverview.vue`（样式）

`.overview-grid` 从双列改为单列：

```diff
- grid-template-columns: minmax(0, 1.64fr) minmax(320px, 0.96fr);
+ grid-template-columns: 1fr;
```

同时删除已无意义的响应式覆盖规则：

```diff
- @media (max-width: 940px) {
-   .overview-grid {
-     grid-template-columns: 1fr;
-   }
- }
```

`WeatherMapPanel` 组件引用及 import 均保留（未删除文件）。

### 6. `src/components/weather/overview/HourlyForecastPanel.vue`（样式）

`.chip-dock` 列数从 3 收缩为 2：

```diff
- grid-template-columns: repeat(3, minmax(0, 1fr));
+ grid-template-columns: repeat(2, minmax(0, 1fr));
```

`.chip` 的 `min-width: 114px` 未修改，按钮本身大小不变。

---

## 同步更新的测试文件（5 个）

| 文件 | 改动内容 |
|------|---------|
| `src/router/__tests__/index.spec.ts` | 删除断言 `city-weather-map` 路由存在的测试用例 |
| `src/views/weather/__tests__/detail/CityOverviewView.spec.ts` | 删除 `city-weather-map` 路由定义、`to-map` 按钮 stub、"切换到地图路由"测试用例 |
| `src/views/weather/__tests__/detail/DailyWeatherView.spec.ts` | 删除 `city-weather-map` 路由定义；导航按钮数量期望从 4 改为 3 |
| `src/views/weather/__tests__/detail/TemperatureTrendView.spec.ts` | 删除 `city-weather-map` 路由定义；`navButtons[2]` 期望路由从 `city-weather-map` 改为 `city-daily-weather` |
| `src/views/weather/__tests__/map/CityWeatherMapView.spec.ts` | `activeNavKey` 期望从 `'weather-map'` 改为 `'overview'`；按钮索引从 `buttons[3]` 改为 `buttons[2]` |

---

## 未改动的文件（架构红线保护）

- `src/components/weather/map/WeatherMapExplorer.vue`
- `src/components/weather/map/WeatherMapPanel.vue`
- `src/layout/AppTopNav.vue`
- `src/store/`、`src/service/`（全部）
- 路由守卫、`meta.navVariant`、`meta.requiresAuth`

---

## 验证结果

```
npm run type-check  →  通过（零错误）
npm run test:unit   →  29 文件，216 用例，全部通过
npm run build       →  成功（2725 modules，无构建错误）
```

---

## 审查核销

| 编号 | 核销项 | 状态 |
|------|--------|------|
| R-1-A | `weatherDetailNavItems` 移除 `weather-map` 项，数组长度为 3 | ✓ |
| R-1-B | `city-weather-map` 路由及 `CityWeatherMapView` import 已删除 | ✓ |
| R-1-C | 4 个视图文件的 `navRouteMap` 均已移除 `weather-map` 键 | ✓ |
| R-1-D | "风场扫描"按钮已删除，`chip-dock` 内剩余 2 个按钮 | ✓ |
| R-2-A | `.overview-grid` 改为单列，响应式覆盖规则已删除 | ✓ |
| R-2-B | `.chip-dock` 改为两列，`.chip` 的 `min-width` 未修改 | ✓ |

**结论：批准**
