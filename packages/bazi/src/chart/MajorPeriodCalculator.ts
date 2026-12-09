/**
 * 大运计算器
 * 负责计算大运的起运、排运和运势分析
 */

import {
	BRANCHES,
	type BranchName,
	STEM_ELEMENTS,
	STEMS,
	type StemName,
	stemYinYang,
} from "@iching/core";
import { childLimitOf, type ChildLimitSpan } from "@iching/core/calendar";
import { BirthInputError } from "@iching/core/time";
import { calculateFullAgeAt, resolveRuntimeCurrentBaziAsOfContext } from "../time-context.ts";
import type { TenGodType } from "../core-types.ts";
import {
	assertGregorianChartInput,
	buildChartTimeContext,
	toSolarDate,
} from "./chartTimeContext.ts";
import { BRANCH_HIDDEN_STEMS, NAYIN_TABLE, TEN_GOD_RELATIONSHIPS } from "./constants.ts";
import type {
	ChartCalculationInput,
	ChartTimeContext,
	FourPillars,
	HiddenStem,
	IMajorPeriodCalculator,
	MajorPeriod,
	MajorPeriodCalculation,
} from "./types.ts";
import { ChartCalculationError } from "./types.ts";

function wrapCycleIndex(index: number, length: number): number {
	return ((index % length) + length) % length;
}

/**
 * 大运顺逆方向：阳男阴女顺排，阴男阳女逆排。
 *
 * 干支阴阳读自 `@iching/core` `stemYinYang`（`YIN_YANG_SOURCE`：《八字命稿精要》第一章二）；
 * 顺逆规则与 `tyme4ts` `ChildLimit.isForward` 一致（`IMPLEMENTED_CALCULATION_CONVENTIONS.qiyunMethod`）。
 */
export function dayunDirectionOf(
	yearStem: StemName,
	gender: "male" | "female",
): "forward" | "backward" {
	const yinYang = stemYinYang(yearStem);
	if (yinYang === undefined) {
		throw new Error(`Invalid year stem for dayun direction: ${String(yearStem)}`);
	}
	if (gender !== "male" && gender !== "female") {
		throw new Error(`Invalid gender for dayun direction: ${String(gender)}`);
	}
	const isYang = yinYang === "阳";
	return (isYang && gender === "male") || (!isYang && gender === "female") ? "forward" : "backward";
}

/**
 * 从月柱按六十甲子顺/逆推进第 `stepIndex`（1 起）步大运的干支。
 * `MajorPeriodCalculator` 与四柱大运序列共用此单一真源。
 */
export function stepDayunGanZhi(
	monthStem: StemName,
	monthBranch: BranchName,
	direction: "forward" | "backward",
	stepIndex: number,
): { stem: StemName; branch: BranchName } {
	if (!Number.isInteger(stepIndex) || stepIndex < 1) {
		throw new RangeError(`stepIndex must be a positive integer; got ${stepIndex}`);
	}
	const monthStemIndex = STEMS.indexOf(monthStem);
	if (monthStemIndex === -1) {
		throw new Error(`Invalid month stem for dayun step: ${String(monthStem)}`);
	}
	const monthBranchIndex = BRANCHES.indexOf(monthBranch);
	if (monthBranchIndex === -1) {
		throw new Error(`Invalid month branch for dayun step: ${String(monthBranch)}`);
	}
	const delta = direction === "forward" ? stepIndex : -stepIndex;
	const stem = STEMS[wrapCycleIndex(monthStemIndex + delta, STEMS.length)];
	const branch = BRANCHES[wrapCycleIndex(monthBranchIndex + delta, BRANCHES.length)];
	if (stem === undefined || branch === undefined) {
		throw new Error(`Failed to resolve dayun GanZhi at step ${stepIndex}`);
	}
	return { stem, branch };
}

export class MajorPeriodCalculator implements IMajorPeriodCalculator {
	/**
	 * 计算大运
	 */
	async calculateMajorPeriods(
		fourPillars: FourPillars,
		input: ChartCalculationInput,
		count: number = 8,
		context?: ChartTimeContext,
	): Promise<MajorPeriodCalculation> {
		assertGregorianChartInput(input);
		try {
			const timeContext = context ?? buildChartTimeContext(input);
			// 起运按真实时刻的北京时间和节气比（author_guidance: AstroZi, 2026-11-08，Q1「C」）。
			const childLimit = childLimitOf(timeContext.beijingTime, input.gender);

			const direction: "forward" | "backward" = childLimit.forward ? "forward" : "backward";

			const { years, months, days, hours, minutes } = childLimit;
			const startAgeExact = this.computeExactAge(childLimit);

			const periods = this.calculateAllPeriods(fourPillars, direction, startAgeExact, count);

			const currentAge = this.calculateCurrentAge(toSolarDate(timeContext), context);
			const currentPeriod = this.findCurrentPeriod(periods, currentAge);
			const nextPeriod = this.findNextPeriod(periods, currentAge);

			const startTime = childLimit.endTime;

			return {
				direction,
				startAge: years,
				startMonth: months,
				startDay: days,
				startAgeExact: Number(startAgeExact.toFixed(4)),
				startAgeDetail: { years, months, days, hours, minutes },
				startDate: {
					year: startTime.year,
					month: startTime.month,
					day: startTime.day,
					hour: startTime.hour,
					minute: startTime.minute,
				},
				totalPeriods: count,
				periods,
				currentPeriod,
				nextPeriod,
			};
		} catch (error) {
			if (error instanceof BirthInputError && error.code === "TIMEZONE_DATA_NOT_INITIALIZED")
				throw error;
			throw new ChartCalculationError(
				`大运计算失败: ${error instanceof Error ? error.message : "未知错误"}`,
				"MAJOR_PERIOD_CALCULATION_ERROR",
				{ fourPillars, input, count },
			);
		}
	}

	/**
	 * 计算起运的精确年龄（含小数）：起运间隔的起点到终点，按回归年 365.2422 天折算。
	 */
	private computeExactAge({ startTime: start, endTime: end }: ChildLimitSpan): number {
		const startUtc = Date.UTC(
			start.year,
			start.month - 1,
			start.day,
			start.hour,
			start.minute,
			start.second,
		);
		const endUtc = Date.UTC(end.year, end.month - 1, end.day, end.hour, end.minute, end.second);
		const years = (endUtc - startUtc) / (365.2422 * 24 * 60 * 60 * 1000);
		return Math.max(years, 0);
	}

	/**
	 * 计算当前年龄（整岁）
	 */
	private calculateCurrentAge(
		solarDate: { year: number; month: number; day: number },
		context?: ChartTimeContext,
	): number {
		const asOfContext = resolveRuntimeCurrentBaziAsOfContext(context?.asOfContext);
		return calculateFullAgeAt(solarDate, asOfContext);
	}

	private roundAge(value: number): number {
		return Number.isFinite(value) ? Math.round(value) : value;
	}

	/**
	 * 计算所有大运期
	 */
	private calculateAllPeriods(
		fourPillars: FourPillars,
		direction: "forward" | "backward",
		startAgeExact: number,
		count: number,
	): MajorPeriod[] {
		const periods: MajorPeriod[] = [];

		for (let i = 0; i < count; i++) {
			const periodStartAge = startAgeExact + i * 10;
			const periodEndAge = periodStartAge + 9;
			const roundedStartAge = this.roundAge(periodStartAge);
			const roundedEndAge = this.roundAge(periodEndAge);

			const { stem, branch } = stepDayunGanZhi(
				fourPillars.month.stem,
				fourPillars.month.branch,
				direction,
				i + 1,
			);
			const stemBranchKey = `${stem}${branch}`;

			// 计算大运信息
			const period: MajorPeriod = {
				period: i + 1,
				startAge: roundedStartAge,
				endAge: roundedEndAge,
				stem,
				branch,
				element: STEM_ELEMENTS[stem],
				naYin: NAYIN_TABLE[stemBranchKey] || "未知",
				hiddenStems: this.getHiddenStems(branch),
				tenGod: this.calculateMajorPeriodTenGod(fourPillars.dayMaster, stem),
			};

			periods.push(period);
		}

		return periods;
	}

	/**
	 * 获取大运藏干
	 */
	private getHiddenStems(branch: BranchName): HiddenStem[] {
		const hiddenStems = BRANCH_HIDDEN_STEMS[branch];
		return hiddenStems ? hiddenStems.map((stem) => ({ ...stem })) : [];
	}

	/**
	 * 计算大运十神
	 */
	private calculateMajorPeriodTenGod(dayMaster: StemName, majorPeriodStem: StemName): TenGodType {
		const relationshipKey = `${dayMaster}${majorPeriodStem}`;
		const tenGod = TEN_GOD_RELATIONSHIPS[relationshipKey];
		return tenGod ? tenGod : "比肩";
	}

	/**
	 * 找到当前大运
	 * 🔧 修复：考虑浮点数精度问题，使用向上取整的endAge进行比较
	 *    例如：44岁应该匹配 34.98-43.98 的大运区间 (向上取整为 35-44)
	 */
	private findCurrentPeriod(periods: MajorPeriod[], currentAge: number): MajorPeriod | undefined {
		return periods.find(
			(period) =>
				currentAge >= Math.floor(period.startAge) && currentAge <= Math.ceil(period.endAge),
		);
	}

	/**
	 * 找到下一大运
	 */
	private findNextPeriod(periods: MajorPeriod[], currentAge: number): MajorPeriod | undefined {
		return periods.find((period) => period.startAge > currentAge);
	}
}
