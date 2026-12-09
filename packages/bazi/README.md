# @iching/bazi

BaZi (Four Pillars of Destiny, 八字排盘) chart facts built on [`@iching/core`](https://www.npmjs.com/package/@iching/core): the four pillars, hidden stems, ten gods (十神), 纳音, 长生, 旬空, stem and branch relations (刑冲合害穿破, 三合, 三会, 暗合), 神煞, luck periods (大运), a validated chart snapshot, and the 7 × 13 paipan view.

基于 `@iching/core` 的八字排盘事实：四柱、藏干、十神、纳音、长生、旬空、干支关系（刑冲合害穿破、三合、三会、暗合）、神煞、大运、经过校验的盘面快照，以及 7 × 13 排盘视图。

It computes facts only. It holds no readings, scores or judgements.

只算事实，不含断语、分数或吉凶。

## Install · 安装

```sh
npm install @iching/bazi zod
```

`@iching/core` comes with it. `zod` (`^4.6.0`) is a peer dependency shared with `@iching/core`. The package is ESM only and ships its TypeScript types.

`@iching/core` 会一并安装。`zod`（`^4.6.0`）是与 `@iching/core` 共用的 peer dependency。本包只提供 ESM，自带 TypeScript 类型。

## Usage · 用法

The birth clock is Gregorian. State the birthplace time either as fixed offsets or as an IANA time zone, and pass the same values to `toChartSnapshot`.

出生钟点用公历。出生地时间用固定偏移或 IANA 时区二选一，并把同样的值传给 `toChartSnapshot`。

### Fixed offsets · 固定偏移

```ts
import { ChartUtils, toChartSnapshot } from "@iching/bazi";

// Synthetic input, not a real person. 合成输入，不是真人。
const timing = {
  utcOffsetMinutes: 480,
  standardOffsetMinutes: 480,
  trueSolarTimePolicy: "none",
  dayBoundaryRule: "zi-hour-23",
} as const;

const chart = await ChartUtils.calculateFullChart({
  year: 2000, month: 1, day: 1, hour: 12, gender: "female", ...timing,
});
const snapshot = toChartSnapshot(chart, {
  calendar: "gregorian", qiyunMethod: "tyme4ts-child-limit", ...timing,
});
// snapshot.dayMaster: "戊"; pillars 己卯 丙子 戊午 戊午
```

Offsets are whole minutes, positive east of UTC. `utcOffsetMinutes` turns the clock into the real instant, which the year and month pillars and 起运 use. `standardOffsetMinutes` gives the birthplace standard clock, which the day and hour pillars use under the `none` policy; any difference is deducted as daylight saving and recorded in the snapshot's `daylightSaving`. The `none` policy rejects negative daylight saving. Fixed offsets need no time zone data.

偏移用整数分钟，UTC 以东为正。`utcOffsetMinutes` 把钟点换成真实时刻，供年柱、月柱和起运使用。`standardOffsetMinutes` 定出生地标准钟点，`none` 档的日柱、时柱用它；两者之差按夏令时扣除，并记在快照的 `daylightSaving`。`none` 档拒收负夏令时。固定偏移不需要时区数据。

### IANA time zones · IANA 时区

Install `tzdata` (verified with `1.0.54`) and initialize it once, through `@iching/core`, before the first IANA chart:

安装 `tzdata`（以 `1.0.54` 验证），在第一次用 IANA 时区排盘前，经 `@iching/core` 初始化一次：

```ts
import { initTimezoneData } from "@iching/core/time";
import tzdata from "tzdata";

initTimezoneData(tzdata);
```

Then replace the two offsets with `timezone: "Asia/Hong_Kong"`. Calling `initTimezoneData` again is harmless. An IANA request before initialization throws `TIMEZONE_DATA_NOT_INITIALIZED`, and a clock that a daylight-saving change skips or repeats throws rather than being guessed.

再把两项偏移换成 `timezone: "Asia/Hong_Kong"`。重复调用 `initTimezoneData` 没有影响。未初始化就用 IANA 时区会抛 `TIMEZONE_DATA_NOT_INITIALIZED`；夏令时切换造成的不存在或重复钟点直接报错，不猜。

### True solar time · 真太阳时

Set `trueSolarTimePolicy` to `"longitude-corrected"` or `"longitude-and-equation-of-time"` and pass `longitude` (degrees, east positive). Only the day and hour pillars read the true solar clock.

把 `trueSolarTimePolicy` 设为 `"longitude-corrected"` 或 `"longitude-and-equation-of-time"`，并传入 `longitude`（度，东经为正）。只有日柱、时柱读真太阳时。

### The 7 × 13 paipan view · 7 × 13 排盘视图

`@iching/bazi/view` turns one chart into plain JSON for a renderer: the natal columns, twelve luck-period columns, 起运, and per-year 流年 and 流月 rows with their interactions. It needs exactly 12 luck periods, so build the chart with `majorPeriodCount: 12` (`ChartUtils.calculateFullChart` computes 8):

`@iching/bazi/view` 把一张盘算成给渲染端用的纯 JSON：原局各柱、十二步大运、起运，以及每年的流年、流月行和干支作用。它需要正好 12 步大运，所以排盘时要设 `majorPeriodCount: 12`（`ChartUtils.calculateFullChart` 只算 8 步）：

```ts
import { BasicChartCalculator } from "@iching/bazi";
import { buildBaziPaipanView, selectBaziPaipanYear } from "@iching/bazi/view";

const chart = await new BasicChartCalculator().calculateBasicChart(
  { year: 2000, month: 1, day: 1, hour: 12, gender: "female",
    timezone: "Asia/Hong_Kong", trueSolarTimePolicy: "none", dayBoundaryRule: "zi-hour-23" },
  { includeTenGods: true, includeMajorPeriods: true, includeNaYin: true, validateInput: true, majorPeriodCount: 12 },
);
const view = buildBaziPaipanView(chart, { referenceYear: 2026, referenceMonth: 12 });
const year = selectBaziPaipanYear(view, 2026); // 丙午
```

The view never reads the system clock: the reference year and month come from the caller.

视图不读系统时钟：参考年月由调用方传入。

By default the view holds every selectable year (birth year to the last luck period's start year + 9, about 120 rows). A first screen that only needs a few years can pass `years`; the other fields stay whole, and every year in the window selects the same as in the full view. The window must lie inside the selectable years (any window within 120 years of the birth year does) or the call throws:

默认视图算全部可选年份（出生年到最后一步大运起年 + 9，约 120 行）。首屏只要几年时可传 `years`：其余字段照旧整份，窗口内每一年选出来与整份视图相同。窗口必须落在可选年份里（出生年起 120 年内都可以），否则抛错：

```ts
const firstScreen = buildBaziPaipanView(chart, {
  referenceYear: 2026, referenceMonth: 12, years: { from: 2021, to: 2031 },
});
```

## API

| Entry point · 入口 | What it holds · 内容 |
| --- | --- |
| `ChartUtils`, `BasicChartCalculator` | Chart calculation: full, quick or four pillars only; `majorPeriodCount` sets the number of luck periods. 排盘：完整、快速或只算四柱；`majorPeriodCount` 定大运步数 |
| `toChartSnapshot`, `chartSnapshotSchema` | A zod-validated snapshot of the chart with its calculation conventions stated. Conventions that disagree with the chart input throw `SNAPSHOT_CONVENTIONS_MISMATCH`. 经 zod 校验、写明计算约定的盘面快照；约定与排盘输入不一致时报错 |
| `relations` | Stem and branch relations: 合, 冲, 刑, 害, 破, 穿, 绝, 三合, 三会, 暗合, plus the contested relations with no default, and `crossChartRelations` for the stem and branch facts between two people's charts (facts only, no readings). 干支关系，另附无默认值的争议关系，以及两人四柱之间的干支关系事实 `crossChartRelations`（只出事实，不给读法） |
| `tables` | Fact tables: 旺相休囚死 by month, branch classes, the hidden stem each 穿 injures, 天干四冲, 反生反克, and the 神煞 catalog. 事实表：月令旺相休囚死、地支分类、穿所伤藏干、天干四冲、反生反克、神煞目录 |
| `getKongWang` | 旬空 for a day pillar. 按日柱查旬空 |
| `@iching/bazi/view` | `buildBaziPaipanView`, `selectBaziPaipanYear`, `PAIPAN_VIEW_RULE_REFS` |

Chart input is Gregorian only; convert a lunar date first with `toGregorianBirth` from `@iching/core/calendar`. Implemented conventions are listed in `IMPLEMENTED_CALCULATION_CONVENTIONS` from `@iching/core`.

排盘只收公历；农历先用 `@iching/core/calendar` 的 `toGregorianBirth` 换算。已实现的计算约定见 `@iching/core` 的 `IMPLEMENTED_CALCULATION_CONVENTIONS`。

## Sources · 出处

Every rule carries its source in the code, and an entry without a pinned source is never promoted to a default.

每条规则都在代码里带出处；没有钉住出处的条目不会升为默认。

- Fact tables export a source reference with the document, the chapter or section and what the table claims. The main texts are 《八字命稿精要》 and 《三命通会》. 事实表导出出处，写明文献、章节和这张表主张什么。主要文献是《八字命稿精要》和《三命通会》。
- Each 神煞 has a status: `sourced` (has a lookup method and a citation), `contested` (the texts disagree or are corrupt, so no default method) or `unresolved` (not found in the pinned texts, so no method). 每条神煞都有状态：`sourced`（有查法和出处）、`contested`（原文互相矛盾或有讹字，没有默认查法）、`unresolved`（钉住的原文里找不到，没有查法）。
- Contested relations are exported as data with their variants, not as switches with a default. 争议关系按数据导出，列出各说，不做带默认值的开关。
- The author's rulings are cited where they decide between readings, with the date and the decision. 在几种说法之间取舍时，引用作者的裁定，写明日期和裁定内容。

The source texts themselves are not shipped with this package.

本包不附带原文。

## How this repository works · 本仓库的维护方式

This package is generated from a private source repository and published from here with npm provenance. `source.json` ties every file to the source commit, and CI fails on any hand edit. Issues are welcome here: report a bug or a question about a rule or its source. Pull requests are not merged here; a fix is made at the source and exported again.

本包由私有源码仓库生成，在这里带 npm provenance 发布。`source.json` 把每个文件对应到源码提交，手改任何文件 CI 都会失败。欢迎在这里开 issue，报告问题或询问某条规则及其出处。这里不合并 Pull Request；修正在源码仓库完成后重新导出。

## License · 许可

Apache-2.0 © 2026 [AstroZi](https://astrozi.ai)
