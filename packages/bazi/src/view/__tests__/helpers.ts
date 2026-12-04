/**
 * 测试共用：按排盘 view 要的 12 步大运排一张盘。
 */
import { BasicChartCalculator } from "../../chart/index.ts";
import type { BasicChartResult, ChartCalculationInput } from "../../chart/types.ts";

/** 北京时间固定偏移，无夏令时；合成输入都按它排。 */
export const FIXED_UTC8 = { utcOffsetMinutes: 480, standardOffsetMinutes: 480 } as const;

export const DEFAULT_RULES = { dayBoundaryRule: "zi-hour-23", trueSolarTimePolicy: "none" } as const;

export function chartOf(input: ChartCalculationInput, majorPeriodCount = 12): Promise<BasicChartResult> {
  return new BasicChartCalculator().calculateBasicChart(input, {
    includeTenGods: true,
    includeMajorPeriods: true,
    includeNaYin: true,
    validateInput: true,
    majorPeriodCount,
  });
}

/** 一个公历出生时刻，固定 UTC+8、子初换日、不用真太阳时。 */
export function birth(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  gender: "male" | "female",
): ChartCalculationInput {
  return { year, month, day, hour, minute, second: 0, gender, ...FIXED_UTC8, ...DEFAULT_RULES };
}
