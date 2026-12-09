/**
 * 大运干支序列确定性推导测试：
 * - 10 年干 × 2 性别与 `ChartUtils.calculateFullChart` 全量对齐（方向 + 前 8 步干支与出现位置）
 * - 甲子/癸亥首尾回绕与 `stepCount` fail-closed
 * - `deriveDayunSequenceFromSnapshot` 覆盖 birth（含/不含 luck）、four-pillars（含/不含 gender）
 */

import { type CalculationConventions, STEMS, type StemName } from "@iching/core";
import { describe, expect, test } from "vitest";
import { ChartUtils } from "../chart/index.ts";
import type { ChartCalculationInput, FourPillars } from "../chart/types.ts";
import {
	dayunDirectionOf as indexDayunDirectionOf,
	deriveDayunSequenceFromSnapshot as indexDeriveDayunSequenceFromSnapshot,
	deriveFourPillarsDayunSequence as indexDeriveFourPillarsDayunSequence,
} from "../index.ts";
import { fourPillarsToChartSnapshot, toChartSnapshot } from "./chart-snapshot.ts";
import {
	dayunDirectionOf,
	deriveDayunSequenceFromSnapshot,
	deriveFourPillarsDayunSequence,
} from "./dayun-sequence.ts";

const CONVENTIONS: CalculationConventions = {
	calendar: "gregorian",
	timezone: "Asia/Shanghai",
	trueSolarTimePolicy: "none",
	dayBoundaryRule: "zi-hour-23",
	qiyunMethod: "tyme4ts-child-limit",
};

function birthInputFor(year: number, gender: "male" | "female"): ChartCalculationInput {
	return {
		year,
		month: 6,
		day: 15,
		hour: 12,
		minute: 0,
		gender,
		timezone: "Asia/Shanghai",
		dayBoundaryRule: "zi-hour-23",
		trueSolarTimePolicy: "none",
	};
}

describe("dayunDirectionOf & deriveFourPillarsDayunSequence — parity with calculateFullChart", () => {
	test("10 年干 × 2 性别与 ChartUtils.calculateFullChart 方向及 8 步干支/出现位置 100% 一致", async () => {
		const seenYearStems = new Set<StemName>();
		// 2004(甲申) .. 2013(癸巳) 覆盖全部十天干，且 6 月 15 日避开立春与夏令时边界
		for (let year = 2004; year <= 2013; year++) {
			for (const gender of ["male", "female"] as const) {
				const result = await ChartUtils.calculateFullChart(birthInputFor(year, gender));
				const majorPeriods = result.majorPeriods;
				expect(majorPeriods).toBeDefined();
				if (majorPeriods === undefined) continue;

				const yearStem = result.fourPillars.year.stem;
				seenYearStems.add(yearStem);

				const expectedDirection = dayunDirectionOf(yearStem, gender);
				expect(expectedDirection).toBe(majorPeriods.direction);

				const derived = deriveFourPillarsDayunSequence(result.fourPillars, gender);
				const snapshot = toChartSnapshot(result, CONVENTIONS);

				expect(derived.basis).toBe("four-pillars");
				expect(derived.direction).toBe(majorPeriods.direction);
				expect(derived.ageKnown).toBe(false);
				expect(derived.startAge).toBeNull();
				expect(derived.startAgeExact).toBeNull();
				expect(derived.steps).toHaveLength(8);
				expect(derived.steps.map((step) => step.ganZhi)).toEqual(
					majorPeriods.periods.slice(0, 8).map((period) => `${period.stem}${period.branch}`),
				);
				expect(derived.steps.map((step) => step.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
				expect(derived.steps.every((step) => step.startAge === null && step.endAge === null)).toBe(
					true,
				);
				expect(derived.steps.map((step) => ({ stem: step.stem, branch: step.branch }))).toEqual(
					snapshot.luck?.dayun.slice(0, 8).map((dayun) => ({
						stem: dayun.stem,
						branch: dayun.branch,
					})),
				);
			}
		}
		expect(seenYearStems).toEqual(new Set(STEMS));
	});

	test("六十甲子首尾回绕与自定义 stepCount", () => {
		const jiaZiMonth: Pick<FourPillars, "year" | "month" | "day" | "hour" | "dayMaster"> = {
			year: { stem: "乙", branch: "丑", ganZhi: "乙丑" },
			month: { stem: "甲", branch: "子", ganZhi: "甲子" },
			day: { stem: "丙", branch: "寅", ganZhi: "丙寅" },
			hour: { stem: "戊", branch: "子", ganZhi: "戊子" },
			dayMaster: "丙",
		};
		// 阴男逆排：甲子逆推第 1 步为癸亥，第 10 步为甲寅，第 12 步为壬子
		const backward = deriveFourPillarsDayunSequence(jiaZiMonth, "male", 12);
		expect(backward.direction).toBe("backward");
		expect(backward.steps).toHaveLength(12);
		expect(backward.steps[0]?.ganZhi).toBe("癸亥");
		expect(backward.steps[9]?.ganZhi).toBe("甲寅");
		expect(backward.steps[11]?.ganZhi).toBe("壬子");

		const guiHaiMonth: Pick<FourPillars, "year" | "month" | "day" | "hour" | "dayMaster"> = {
			year: { stem: "甲", branch: "子", ganZhi: "甲子" },
			month: { stem: "癸", branch: "亥", ganZhi: "癸亥" },
			day: { stem: "丙", branch: "寅", ganZhi: "丙寅" },
			hour: { stem: "戊", branch: "子", ganZhi: "戊子" },
			dayMaster: "丙",
		};
		// 阳男顺排：癸亥顺推第 1 步回绕到甲子
		const forward = deriveFourPillarsDayunSequence(guiHaiMonth, "male", 2);
		expect(forward.direction).toBe("forward");
		expect(forward.steps.map((step) => step.ganZhi)).toEqual(["甲子", "乙丑"]);
	});

	test("非法 stepCount（非正整数）fail-closed 抛 RangeError", () => {
		const pillars: Pick<FourPillars, "year" | "month" | "day" | "hour" | "dayMaster"> = {
			year: { stem: "庚", branch: "午", ganZhi: "庚午" },
			month: { stem: "辛", branch: "巳", ganZhi: "辛巳" },
			day: { stem: "庚", branch: "辰", ganZhi: "庚辰" },
			hour: { stem: "癸", branch: "未", ganZhi: "癸未" },
			dayMaster: "庚",
		};
		for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => deriveFourPillarsDayunSequence(pillars, "male", bad)).toThrow(RangeError);
		}
	});
});

describe("deriveDayunSequenceFromSnapshot", () => {
	test("birth 快照含 luck：按原起运年龄投影，并尊重 stepCount 截断", async () => {
		const result = await ChartUtils.calculateFullChart(birthInputFor(2010, "male"));
		const snapshot = toChartSnapshot(result, CONVENTIONS);

		const full = deriveDayunSequenceFromSnapshot(snapshot);
		expect(full).not.toBeNull();
		expect(full?.basis).toBe("birth");
		expect(full?.direction).toBe(snapshot.luck?.direction);
		expect(full?.ageKnown).toBe(true);
		expect(full?.startAge).toBe(snapshot.luck?.startAge);
		expect(full?.startAgeExact).toBe(snapshot.luck?.startAgeExact);
		expect(full?.steps).toHaveLength(8);
		expect(full?.steps[0]).toEqual({
			index: snapshot.luck?.dayun[0]?.index,
			startAge: snapshot.luck?.dayun[0]?.startAge,
			endAge: snapshot.luck?.dayun[0]?.endAge,
			ganZhi: `${snapshot.luck?.dayun[0]?.stem.stem}${snapshot.luck?.dayun[0]?.branch.branch}`,
			stem: snapshot.luck?.dayun[0]?.stem,
			branch: snapshot.luck?.dayun[0]?.branch,
		});

		const sliced = deriveDayunSequenceFromSnapshot(snapshot, 3);
		expect(sliced?.steps).toHaveLength(3);
		expect(sliced?.steps).toEqual(full?.steps.slice(0, 3));
	});

	test("birth 快照不含 luck（quick chart）：fail-closed 返回 null", async () => {
		const result = await ChartUtils.calculateQuickChart(birthInputFor(2010, "male"));
		const snapshot = toChartSnapshot(result, CONVENTIONS);
		expect(snapshot.luck).toBeNull();
		expect(deriveDayunSequenceFromSnapshot(snapshot)).toBeNull();
	});

	test("four-pillars 快照带 gender：推出与同盘 birth 快照完全一致的干支与出现位置，年龄为 null", async () => {
		for (const gender of ["male", "female"] as const) {
			const birthResult = await ChartUtils.calculateFullChart(birthInputFor(2010, gender));
			const birthSnapshot = toChartSnapshot(birthResult, CONVENTIONS);
			const fpSnapshot = fourPillarsToChartSnapshot(birthResult.fourPillars, CONVENTIONS, gender);

			const fromBirth = deriveDayunSequenceFromSnapshot(birthSnapshot);
			const fromFp = deriveDayunSequenceFromSnapshot(fpSnapshot);

			expect(fromBirth).not.toBeNull();
			expect(fromFp).not.toBeNull();
			expect(fromFp?.basis).toBe("four-pillars");
			expect(fromFp?.ageKnown).toBe(false);
			expect(fromFp?.startAge).toBeNull();
			expect(fromFp?.startAgeExact).toBeNull();
			expect(fromFp?.direction).toBe(fromBirth?.direction);
			expect(
				fromFp?.steps.map((step) => ({
					index: step.index,
					ganZhi: step.ganZhi,
					stem: step.stem,
					branch: step.branch,
				})),
			).toEqual(
				fromBirth?.steps.map((step) => ({
					index: step.index,
					ganZhi: step.ganZhi,
					stem: step.stem,
					branch: step.branch,
				})),
			);
		}
	});

	test("four-pillars 快照缺 gender：fail-closed 返回 null，不猜性别", async () => {
		const birthResult = await ChartUtils.calculateFullChart(birthInputFor(2010, "male"));
		const fpNoGender = fourPillarsToChartSnapshot(birthResult.fourPillars, CONVENTIONS);
		expect(fpNoGender.gender).toBeUndefined();
		expect(deriveDayunSequenceFromSnapshot(fpNoGender)).toBeNull();
	});

	test("包根入口 @iching/bazi 导出同一组函数引用", () => {
		expect(indexDayunDirectionOf).toBe(dayunDirectionOf);
		expect(indexDeriveFourPillarsDayunSequence).toBe(deriveFourPillarsDayunSequence);
		expect(indexDeriveDayunSequenceFromSnapshot).toBe(deriveDayunSequenceFromSnapshot);
	});
});
