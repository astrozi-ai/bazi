/**
 * 两盘干支关系事实（#551，#435 P0）。
 *
 * 甲乙两人各自的四柱逐对比较：甲盘每一柱对乙盘每一柱，天干看五合与相克，地支看六合、半合、
 * 暗合、冲、穿、刑、破、绝。成员全部取自本模块同目录的关系表，不另立定义；本仓「穿」与「害」
 * 是同一张表，这里只记「穿」。
 *
 * 只出事实：不排车道、不算隔位（两张盘之间没有相邻概念）、不打分、不给读法。
 * 两盘之间怎么读没有书源，按作者 2026-12-04 裁定交 agent（#435，PAIR-Q1 答 b；
 * author_guidance: AstroZi, 2026-12-04）。
 *
 * 甲乙互换时结果镜像：`a`／`b` 对调，`members` 对调，相克的 `controller` 对调。
 * 缺时柱（出生时辰不明）的盘不出涉及该柱的事实。
 */
import { type BranchName, type ElementName, type StemName } from "@iching/core";

import { isBranchAbsolute } from "./branch-absolute.ts";
import {
	isBranchHiddenHarmony,
	isClash,
	isDestruction,
	isPartialThreeCombination,
	isPiercing,
	isPunishment,
	isSixCombination,
} from "./branch-relations.ts";
import { isStemClash, isStemCombination } from "./stem-relations.ts";

export const CROSS_CHART_PILLAR_SLOTS = ["year", "month", "day", "hour"] as const;
export type CrossChartPillarSlot = (typeof CROSS_CHART_PILLAR_SLOTS)[number];

/** 输出顺序即此顺序；同一对可同时命中几种，全部列出，不判主次。 */
export const CROSS_CHART_BRANCH_KINDS = [
	"six_combination",
	"partial_three_combination",
	"hidden_harmony",
	"clash",
	"piercing",
	"punishment",
	"destruction",
	"absolute",
] as const;
export type CrossChartBranchKind = (typeof CROSS_CHART_BRANCH_KINDS)[number];

export type CrossChartPillar = { readonly stem: StemName; readonly branch: BranchName };

/** 一张盘的柱；缺哪柱（通常是时柱）就不出涉及哪柱的事实。 */
export type CrossChartPillars = Partial<Record<CrossChartPillarSlot, CrossChartPillar>>;

type PairPosition = { a: CrossChartPillarSlot; b: CrossChartPillarSlot };

export type CrossChartStemRelation = PairPosition & {
	layer: "stem";
	members: [StemName, StemName];
} & (
		| { kind: "combination"; element: ElementName }
		/** 相克：`controller` 是克者所在的盘。 */
		| { kind: "control"; controller: "a" | "b" }
	);

export type CrossChartBranchRelation = PairPosition & {
	layer: "branch";
	members: [BranchName, BranchName];
} & (
		| { kind: "six_combination"; element: string }
		| { kind: "partial_three_combination"; element: string; missing: BranchName }
		| { kind: Exclude<CrossChartBranchKind, "six_combination" | "partial_three_combination"> }
	);

export type CrossChartRelation = CrossChartStemRelation | CrossChartBranchRelation;

type BranchKindFacts = { kind: CrossChartBranchKind; element?: string; missing?: BranchName };

const PLAIN_BRANCH_PREDICATES: ReadonlyArray<
	[
		Exclude<CrossChartBranchKind, "six_combination" | "partial_three_combination">,
		(x: BranchName, y: BranchName) => boolean,
	]
> = [
	["hidden_harmony", isBranchHiddenHarmony],
	["clash", isClash],
	["piercing", isPiercing],
	["punishment", isPunishment],
	["destruction", isDestruction],
	["absolute", isBranchAbsolute],
];

function stemFacts(position: PairPosition, x: StemName, y: StemName): CrossChartStemRelation[] {
	const base = { ...position, layer: "stem" as const, members: [x, y] as [StemName, StemName] };
	const facts: CrossChartStemRelation[] = [];
	const element = isStemCombination(x, y);
	if (element !== null) facts.push({ ...base, kind: "combination", element });
	if (isStemClash(x, y)) facts.push({ ...base, kind: "control", controller: "a" });
	if (isStemClash(y, x)) facts.push({ ...base, kind: "control", controller: "b" });
	return facts;
}

function branchKindFacts(x: BranchName, y: BranchName): BranchKindFacts[] {
	const facts: BranchKindFacts[] = [];
	const six = isSixCombination(x, y);
	if (six !== null) facts.push({ kind: "six_combination", element: six });
	const half = isPartialThreeCombination(x, y);
	if (half !== null)
		facts.push({ kind: "partial_three_combination", element: half.element, missing: half.missing });
	for (const [kind, holds] of PLAIN_BRANCH_PREDICATES) {
		if (holds(x, y)) facts.push({ kind });
	}
	return facts;
}

function branchFacts(
	position: PairPosition,
	x: BranchName,
	y: BranchName,
): CrossChartBranchRelation[] {
	const base = {
		...position,
		layer: "branch" as const,
		members: [x, y] as [BranchName, BranchName],
	};
	return branchKindFacts(x, y).map((facts) => ({ ...base, ...facts }) as CrossChartBranchRelation);
}

function presentSlots(pillars: CrossChartPillars): CrossChartPillarSlot[] {
	return CROSS_CHART_PILLAR_SLOTS.filter((slot) => pillars[slot] !== undefined);
}

/**
 * 甲盘 `a` 与乙盘 `b` 之间的全部干支关系事实。顺序固定：甲盘柱序，再乙盘柱序，同一对里天干在前、
 * 地支在后，地支按 `CROSS_CHART_BRANCH_KINDS` 的顺序。
 */
export function crossChartRelations(
	a: CrossChartPillars,
	b: CrossChartPillars,
): CrossChartRelation[] {
	const facts: CrossChartRelation[] = [];
	for (const slotA of presentSlots(a)) {
		for (const slotB of presentSlots(b)) {
			const left = a[slotA]!;
			const right = b[slotB]!;
			const position = { a: slotA, b: slotB };
			facts.push(
				...stemFacts(position, left.stem, right.stem),
				...branchFacts(position, left.branch, right.branch),
			);
		}
	}
	return facts;
}
