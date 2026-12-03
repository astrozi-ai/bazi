/**
 * 每个可选年份一行：流年列、所在大运、流月、干支作用键。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/years.ts` 与 AstroZi `packages/shared/src/domain/bazi/iching-paipan/years.ts`
 * 合并（地基方案阶段 2）。与来源的差异：
 * - 年干支、流月（节日与月柱）都从 `@iching/core/calendar` 取（tyme4ts），不再自带干支轮转或月干推法。
 * - 流年列每个可选年份都给出，不再在 100 岁后印占位。
 * - 不注入神煞 resolver：大运、流年两列神煞只读岁运神煞目录（`../tables/shensha-luck.ts`，#453）。
 *
 * 流年按公历年标干支、大运按公历年落格，都是沿用 AstroZi 表的按年取整（`unresolved`，见 `./source-refs.ts`）。
 */
import { monthPillarsOf, yearGanZhiOf } from "@iching/core/calendar";
import { dayunInteractionKeyOf, interactionKeyOf } from "./interactions.ts";
import type { ShenShaChart } from "../tables/shensha.ts";
import { type ColumnContext, columnOfGanZhi } from "./pillar-column.ts";
import { luckShenShaOf } from "./shensha.ts";
import type { BaziPaipanDayunRef, BaziPaipanFortune, BaziPaipanGanZhi, BaziPaipanYear } from "./types.ts";

/** 一步大运在表上占的公历年：`startYear..startYear + 9`。 */
export interface DayunSpan {
  index: number;
  ganZhi: BaziPaipanGanZhi;
  startYear: number;
}

export function dayunSpansOf(fortune: BaziPaipanFortune): DayunSpan[] {
  return fortune.dayun.map(({ stem, branch, startYear }, index) => ({ index, ganZhi: { stem, branch }, startYear }));
}

export function dayunSpanForYear(spans: readonly DayunSpan[], year: number): DayunSpan | null {
  return spans.find((span) => span.startYear <= year && year < span.startYear + 10) ?? null;
}

function dayunRefOf(span: DayunSpan | null): BaziPaipanDayunRef {
  return span === null ? { kind: "none" } : { kind: "period", index: span.index };
}

export interface YearContext {
  birthYear: number;
  column: ColumnContext;
  spans: readonly DayunSpan[];
  /** 原局四柱与性别，岁运神煞以它起查。 */
  shenShaChart: ShenShaChart;
}

function buildYear(context: YearContext, year: number): BaziPaipanYear {
  const span = dayunSpanForYear(context.spans, year);
  const ganZhi = yearGanZhiOf(year);
  const dayun = span === null ? null : span.ganZhi;
  return {
    year,
    age: year - context.birthYear + 1,
    ganZhi,
    table: {
      liunian: columnOfGanZhi(context.column, ganZhi),
      dayun: dayunRefOf(span),
      shenSha: {
        liunian: luckShenShaOf(context.shenShaChart, "LN", ganZhi),
        dayun: dayun === null ? [] : luckShenShaOf(context.shenShaChart, "DY", dayun),
      },
    },
    liuyue: monthPillarsOf(year),
    interactionKey: interactionKeyOf(year, dayun),
    dayunInteractionKey: dayunInteractionKeyOf(dayun),
  };
}

/** `from..to` 每年一行，按年序。 */
export function buildYears(context: YearContext, from: number, to: number): BaziPaipanYear[] {
  return Array.from({ length: to - from + 1 }, (_, offset) => buildYear(context, from + offset));
}
