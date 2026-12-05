/**
 * 两盘干支关系事实（#551，#435 P0）。
 *
 * Given 两人各自的四柱 When 逐对比较 Then 只出关系事实：成员取自本仓唯一关系表，
 * 不排车道、不算隔位、不给读法；甲乙互换时结果镜像。
 */
import { BRANCHES, STEMS, type BranchName, type StemName } from "@iching/core";
import { describe, expect, test } from "vitest";

import {
	CROSS_CHART_BRANCH_KINDS,
	crossChartRelations,
	type CrossChartPillars,
	type CrossChartRelation,
} from "./cross-chart.ts";
import * as relations from "./index.ts";

const ALL_BRANCHES = BRANCHES as readonly BranchName[];
const ALL_STEMS = STEMS as readonly StemName[];

/** 只有日柱的盘：便于把一对干支单独拿出来比。 */
function dayOnly(stem: StemName, branch: BranchName): CrossChartPillars {
	return { day: { stem, branch } };
}

function fourPillars(spec: string): CrossChartPillars {
	const [year, month, day, hour] = spec.split(" ");
	const pillar = (gz: string) => ({ stem: gz[0] as StemName, branch: gz[1] as BranchName });
	return { year: pillar(year!), month: pillar(month!), day: pillar(day!), hour: pillar(hour!) };
}

function mirror(relation: CrossChartRelation): CrossChartRelation {
	const swapped = {
		...relation,
		a: relation.b,
		b: relation.a,
		members: [relation.members[1], relation.members[0]],
	};
	if (relation.layer === "stem" && relation.kind === "control") {
		return {
			...swapped,
			controller: relation.controller === "a" ? "b" : "a",
		} as CrossChartRelation;
	}
	return swapped as CrossChartRelation;
}

function canonical(list: readonly CrossChartRelation[]): string[] {
	return list.map((item) => JSON.stringify(item)).sort();
}

function kindsBetween(left: BranchName, right: BranchName): string[] {
	return crossChartRelations(dayOnly("甲", left), dayOnly("甲", right))
		.filter((item) => item.layer === "branch")
		.map((item) => item.kind);
}

describe("Given two charts with one known pair", () => {
	test("When the day stems are 甲 and 己 Then a stem combination to 土 is reported", () => {
		const result = crossChartRelations(dayOnly("甲", "子"), dayOnly("己", "子"));
		expect(result).toContainEqual({
			layer: "stem",
			kind: "combination",
			a: "day",
			b: "day",
			members: ["甲", "己"],
			element: "土",
		});
	});

	test("When chart A's stem 庚 controls chart B's stem 甲 Then the controller is A", () => {
		const result = crossChartRelations(dayOnly("庚", "子"), dayOnly("甲", "子"));
		expect(result).toContainEqual({
			layer: "stem",
			kind: "control",
			a: "day",
			b: "day",
			members: ["庚", "甲"],
			controller: "a",
		});
	});

	test("When chart B's stem controls chart A's stem Then the controller is B", () => {
		const result = crossChartRelations(dayOnly("甲", "子"), dayOnly("庚", "子"));
		expect(result.filter((item) => item.kind === "control")).toEqual([
			{
				layer: "stem",
				kind: "control",
				a: "day",
				b: "day",
				members: ["甲", "庚"],
				controller: "b",
			},
		]);
	});

	test("When the stems neither combine nor control Then no stem fact is reported", () => {
		const result = crossChartRelations(dayOnly("甲", "子"), dayOnly("乙", "子"));
		expect(result.filter((item) => item.layer === "stem")).toEqual([]);
	});

	test("When the day branches are 午 and 未 Then a six combination to 土 is reported", () => {
		const result = crossChartRelations(dayOnly("甲", "午"), dayOnly("甲", "未"));
		expect(result).toContainEqual({
			layer: "branch",
			kind: "six_combination",
			a: "day",
			b: "day",
			members: ["午", "未"],
			element: "土",
		});
	});

	test("When the day branches are 申 and 子 Then a half combination names the element and the missing branch", () => {
		const result = crossChartRelations(dayOnly("甲", "申"), dayOnly("甲", "子"));
		expect(result).toContainEqual({
			layer: "branch",
			kind: "partial_three_combination",
			a: "day",
			b: "day",
			members: ["申", "子"],
			element: "水",
			missing: "辰",
		});
	});

	test("When the pair carries several relations at once Then every one is reported and none is ranked", () => {
		expect(kindsBetween("巳", "申")).toEqual(["six_combination", "punishment", "destruction"]);
		expect(kindsBetween("寅", "亥")).toEqual(["six_combination", "destruction"]);
		expect(kindsBetween("丑", "未")).toEqual(["clash", "punishment"]);
		expect(kindsBetween("子", "未")).toEqual(["piercing"]);
		expect(kindsBetween("寅", "丑")).toEqual(["hidden_harmony"]);
		expect(kindsBetween("子", "戌")).toEqual(["hidden_harmony"]);
		expect(kindsBetween("卯", "申")).toEqual(["hidden_harmony", "absolute"]);
		expect(kindsBetween("子", "巳")).toEqual(["absolute"]);
		expect(kindsBetween("辰", "辰")).toEqual(["punishment"]);
		expect(kindsBetween("子", "子")).toEqual([]);
	});
});

describe("Given every branch pair", () => {
	const predicates: Record<
		(typeof CROSS_CHART_BRANCH_KINDS)[number],
		(x: BranchName, y: BranchName) => boolean
	> = {
		six_combination: (x, y) => relations.isSixCombination(x, y) !== null,
		partial_three_combination: (x, y) => relations.isPartialThreeCombination(x, y) !== null,
		hidden_harmony: relations.isBranchHiddenHarmony,
		clash: relations.isClash,
		piercing: relations.isPiercing,
		punishment: relations.isPunishment,
		destruction: relations.isDestruction,
		absolute: relations.isBranchAbsolute,
	};

	test("When compared across charts Then each kind is reported exactly when the relation table says so", () => {
		for (const left of ALL_BRANCHES) {
			for (const right of ALL_BRANCHES) {
				const kinds = kindsBetween(left, right);
				const expected = CROSS_CHART_BRANCH_KINDS.filter((kind) => predicates[kind](left, right));
				expect(kinds, `${left}${right}`).toEqual(expected);
			}
		}
	});
});

describe("Given every stem pair", () => {
	test("When compared across charts Then combination and control follow the stem relation table", () => {
		for (const left of ALL_STEMS) {
			for (const right of ALL_STEMS) {
				const stems = crossChartRelations(dayOnly(left, "子"), dayOnly(right, "子")).filter(
					(item) => item.layer === "stem",
				);
				const combination = relations.isStemCombination(left, right);
				expect(
					stems.some((item) => item.kind === "combination"),
					`${left}${right}`,
				).toBe(combination !== null);
				const control = relations.isStemClash(left, right) || relations.isStemClash(right, left);
				expect(
					stems.some((item) => item.kind === "control"),
					`${left}${right}`,
				).toBe(control);
			}
		}
	});
});

describe("Given two full charts", () => {
	const chartA = fourPillars("甲寅 丁丑 乙亥 丁亥");
	const chartB = fourPillars("庚午 戊寅 辛未 己亥");

	test("When chart A and chart B swap places Then the facts mirror each other", () => {
		const forward = crossChartRelations(chartA, chartB);
		const backward = crossChartRelations(chartB, chartA);
		expect(forward.length).toBeGreaterThan(0);
		expect(canonical(backward)).toEqual(canonical(forward.map(mirror)));
	});

	test("When compared Then pillars other than the day pillar are paired too", () => {
		const result = crossChartRelations(chartA, chartB);
		expect(result).toContainEqual({
			layer: "branch",
			kind: "six_combination",
			a: "year",
			b: "hour",
			members: ["寅", "亥"],
			element: "木",
		});
		expect(result).toContainEqual({
			layer: "branch",
			kind: "partial_three_combination",
			a: "day",
			b: "day",
			members: ["亥", "未"],
			element: "木",
			missing: "卯",
		});
	});

	test("When compared Then facts come in pillar order of A, then B, stems before branches", () => {
		const slot = { year: 0, month: 1, day: 2, hour: 3 } as const;
		const key = (item: CrossChartRelation) =>
			slot[item.a] * 8 + slot[item.b] * 2 + (item.layer === "stem" ? 0 : 1);
		const keys = crossChartRelations(chartA, chartB).map(key);
		expect(keys).toEqual([...keys].sort((x, y) => x - y));
	});

	test("When compared twice Then the output is identical", () => {
		expect(crossChartRelations(chartA, chartB)).toEqual(crossChartRelations(chartA, chartB));
	});
});

describe("Given a chart without a birth hour", () => {
	test("When compared Then no fact refers to that chart's hour pillar", () => {
		const withHour = fourPillars("甲寅 丁丑 乙亥 丁亥");
		const { hour: _hour, ...noHour } = withHour;
		const result = crossChartRelations(noHour, withHour);
		expect(result.some((item) => item.a === "hour")).toBe(false);
		expect(result.some((item) => item.b === "hour")).toBe(true);
	});
});
