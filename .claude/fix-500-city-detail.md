# 城市详情页 500 错误修复记录

**日期：** 2026-05-09  
**分支：** main  
**修复人：** Claude Code

---

## 问题描述

进入城市详情页（`/weather/:cityName`）时，前端发送 `GET /api/cities`（无 keyword、已登录），后端返回 500，导致页面白屏或数据丢失。

---

## 根因分析

### 后端根因（R-0-A）

文件：`weather-backend/src/cities/user-cities.service.ts`，方法 `toUserCityResponse`

`getUserCitiesResponse` 内部对每个城市并发调用 `toUserCityResponse`（通过 `Promise.all`）。`toUserCityResponse` 中：

- `getCityWeatherBundle` 已有 `try/catch` 降级，单城市 bundle 失败不会中断整体响应。
- **`getCitySummary`（获取 `weatherText` / `temperature`）没有 `try/catch`**，一旦抛出异常（城市不存在、坐标缺失、第三方 API 不可用），`Promise.all` 整体 reject，整个 `GET /api/cities` 返回 500。

### 前端状态（R-0-B）

文件：`src/store/city.ts`，方法 `fetchCities`

前端 `fetchCities` 的 `catch` 块已正确保留 `cities` 调用前的值（不清空），`finally` 已释放 `loading`。R-0-B 无需修改。

### 409 打地鼠问题

文件：`src/store/city.ts`，方法 `createCityByName`

409 分支在刷新列表后，若城市不在列表中，会设置 `'城市添加异常，请稍后重试'` 而非保留 409 原始提示；若刷新失败，会被刷新失败的错误消息覆盖。两种情况都违反了"409 提示不得被覆盖"的约束。

---

## 修复内容

### 1. 后端：`getCitySummary` 降级保护

**文件：** `weather-backend/src/cities/user-cities.service.ts`

**修改前：**
```typescript
const summary = includeWeatherSummary
  ? await this.weatherService.getCitySummary(city.cityId, {
      preferCache: true,
      allowFetch: true,
    })
  : undefined;
```

**修改后：**
```typescript
let summary: Awaited<ReturnType<typeof this.weatherService.getCitySummary>> | undefined;
if (includeWeatherSummary) {
  try {
    summary = await this.weatherService.getCitySummary(city.cityId, {
      preferCache: true,
      allowFetch: true,
    });
  } catch {
    // Single city summary failure must not kill the entire list response.
    summary = undefined;
  }
}
```

**效果：** 任意城市的 `getCitySummary` 失败时，该城市的 `weatherText` / `temperature` 降级为空字符串，不中断整个列表响应，`GET /api/cities` 不再返回 500。

### 2. 前端：409 分支错误消息保护

**文件：** `src/store/city.ts`，`createCityByName` 方法

**修改前：**
```typescript
if (errorMessage.includes('409') || ...) {
  try {
    await this.fetchCities('')
    const cityExists = this.cities.some(...)
    if (cityExists) {
      this.setError('城市已存在，请勿重复添加')
    } else {
      this.setError('城市添加异常，请稍后重试')  // 错误：覆盖了 409 提示
    }
  } catch {
    this.setError(errorMessage)  // 错误：被刷新失败消息覆盖
  }
}
```

**修改后：**
```typescript
if (errorMessage.includes('409') || ...) {
  const conflictMessage = '城市已存在，请勿重复添加'
  try {
    await this.fetchCities('')
  } catch {
    // ignore refresh failure
  }
  // Always restore the 409 prompt — fetchCities may overwrite error on success or failure.
  this.setError(conflictMessage)
}
```

**效果：** 无论刷新列表成功还是失败，409 的用户提示始终为 `'城市已存在，请勿重复添加'`，不被其他消息覆盖。

---

## 新增测试

**文件：** `src/store/__tests__/city.spec.ts`

新增 3 个测试用例（review.md 7.1 节要求）：

| 测试名称 | 覆盖场景 |
|---------|---------|
| `createCityByName 409 branch: refresh success sets "城市已存在" error` | 409 后刷新成功，error 为"城市已存在" |
| `createCityByName 409 branch: refresh failure preserves 409 original error` | 409 后刷新失败，error 仍为"城市已存在" |
| `ensureCitiesLoaded failure keeps existing cities and releases loading` | ensureCitiesLoaded 失败后 cities 不清空，loading 释放 |

---

## 验证结果

```
Test Files  29 passed (29)
Tests       218 passed (218)
```

所有测试通过，无回归。

---

## 审查核销

| 编号 | 核销项 | 状态 |
|------|--------|------|
| R-0-A | 后端 `getCitySummary` 已包裹 `try/catch`，失败时降级返回空字符串 | ✓ 已修复 |
| R-0-B | 前端 `fetchCities` 的 `catch` 块保留 `cities` 调用前的值，`finally` 释放 `loading` | ✓ 已确认（无需修改） |

**结论：批准** — R-0-A 和 R-0-B 均已核销，城市详情页 500 处理、409 状态保护、状态一致性无明显风险。
