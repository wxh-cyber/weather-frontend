# 测试覆盖补全记录

**日期：** 2026-05-10
**分支：** no-map
**改动人：** Claude Code
**触发原因：** `.github/prompt.md` 中"测试覆盖缺口"章节要求补充 service 层和工具函数测试

---

## 改动目标

补全 `prompt.md` 中明确列出的两处测试覆盖缺口：

1. `src/service/weather.ts` — 天气数据 service 层无测试文件
2. `src/utils/weather/cityNameDisplay.ts` — 特殊别名逻辑（如 `虎门 → 东莞市`）无测试用例

---

## 新增文件

### `src/service/weather.spec.ts`（新建）

覆盖 `weather.ts` 全部 5 个导出函数，通过 `vi.mock('./http')` 隔离 HTTP 层，验证每个函数向正确端点传递正确参数：

| 测试用例 | 覆盖函数 | 验证内容 |
|---------|---------|---------|
| `getReverseGeocode passes lat and lng as params` | `getReverseGeocode` | `GET /weather/reverse-geocode`，params `{ lat, lng }` |
| `getCurrentWeather passes cityId as param` | `getCurrentWeather` | `GET /weather/current`，params `{ cityId }` |
| `getHourlyWeather passes cityId as param` | `getHourlyWeather` | `GET /weather/hourly`，params `{ cityId }` |
| `getDailyWeather passes cityId as param` | `getDailyWeather` | `GET /weather/daily`，params `{ cityId }` |
| `getDailyWeatherDetail passes cityId as param` | `getDailyWeatherDetail` | `GET /weather/daily-detail`，params `{ cityId }` |

测试模式与 `src/service/city.spec.ts` 保持一致：`vi.mock` + `mockResolvedValue` + `toHaveBeenCalledWith`。

---

## 已存在文件（确认覆盖充分）

### `src/utils/weather/cityNameDisplay.spec.ts`（已存在，无需新建）

文件已存在于 `src/utils/weather/cityNameDisplay.spec.ts`，覆盖：

- `normalizeCityInput`：空白字符处理
- `resolveCanonicalCityName`：特殊别名（`虎门`、`虎门镇`）、特别行政区（`香港`、`澳门`）、区级后缀规则（`洪山`、`沙市`）
- `resolveDisplayCityName`：未配置城市名保持不变
- `isEquivalentCityName`：正反例等价判断

5 个用例全部通过，覆盖 `prompt.md` 要求的所有别名场景。

---

## 同步更新的文档文件

### `.github/review.md`

在原有 R-1-A 至 R-1-D 基础上新增两个核销项：

| 编号 | 核销项 |
|------|--------|
| R-2-A | `src/service/weather.spec.ts` 存在，覆盖全部 5 个导出函数，`http` 已 mock，用例全部通过 |
| R-2-B | `src/utils/weather/cityNameDisplay.spec.ts` 存在，覆盖特殊别名逻辑，用例全部通过 |

---

## 未改动的文件

- `src/service/weather.ts`（只新增测试，不修改实现）
- `src/utils/weather/cityNameDisplay.ts`（只确认测试，不修改实现）
- 所有 store、router、组件文件

---

## 验证结果

```
npm run type-check  →  通过（零错误）
npm run test:unit   →  30 文件，221 用例，全部通过（较上次 +1 文件，+5 用例）
npm run build       →  通过（2725 modules，仅已知 chunk 大小警告）
```

---

## 审查核销

| 编号 | 核销项 | 状态 |
|------|--------|------|
| R-2-A | `src/service/weather.spec.ts` 新建，5 个用例全部通过 | ✓ |
| R-2-B | `src/utils/weather/cityNameDisplay.spec.ts` 已存在，5 个用例全部通过 | ✓ |

**结论：批准**
