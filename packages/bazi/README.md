# @iching/bazi

传给 `ChartUtils.calculateFullChart` 的出生钟点使用公历。出生地时间有两种输入，选其中一种，并在 `toChartSnapshot` 的计算约定中传入相同的时区或偏移。

## 固定偏移

```ts
import { ChartUtils, toChartSnapshot } from "@iching/bazi";

const timing = {
  utcOffsetMinutes: 660,
  standardOffsetMinutes: 630,
  trueSolarTimePolicy: "none",
  dayBoundaryRule: "zi-hour-23",
} as const;
const chart = await ChartUtils.calculateFullChart({
  year: 2024, month: 1, day: 15, hour: 12, gender: "male", ...timing,
});
const snapshot = toChartSnapshot(chart, {
  calendar: "gregorian", qiyunMethod: "tyme4ts-child-limit", ...timing,
});
```

偏移用整数分钟，UTC 以东为正。`utcOffsetMinutes` 把出生钟点换成真实时刻，供年柱、月柱和起运使用。`standardOffsetMinutes` 定出生地标准钟点，供 `none` 档日柱、时柱使用。上例从钟点扣去 30 分钟夏令时，快照在 `daylightSaving` 中记录这次调整。`none` 档拒收负夏令时。固定偏移排盘无需安装或加载 `tzdata`。[作者裁定 #262](https://github.com/Ancienttwo/fortune-algo/issues/262#issuecomment-7155987875)

## IANA 时区

由宿主安装 `tzdata`（本包验证使用 `1.0.52`），在第一次用 IANA 时区排盘前调用 `initTimezoneData`。

```ts
import { initTimezoneData } from "@iching/bazi";
import tzdata from "tzdata";

initTimezoneData(tzdata);
```

将示例 `timing` 中的两项偏移换成 `timezone: "Asia/Shanghai"`。第一次成功初始化后，可重复调用 `initTimezoneData`。未初始化的 IANA 请求报 `TIMEZONE_DATA_NOT_INITIALIZED`。夏令时跳过或回拨造成的不存在或重复钟点仍会按 IANA 路径报错。已经选定偏移的宿主可用固定偏移表达回拨时段的真实时刻。

`@iching/bazi` 和 `@iching/core` 共用宿主安装的 `zod`（`^3.25.0 || ^4.0.0`）。
