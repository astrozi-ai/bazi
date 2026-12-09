/**
 * 确定性大运干支序列投影（不改动 ChartSnapshot schema / 既有输出字节）。
 *
 * 规则出处：
 * - 干支阴阳：`@iching/core` `YIN_YANG_SOURCE`（《八字命稿精要》第一章二）。
 * - 阳男阴女顺排、阴男阳女逆排及月柱六十甲子步进：与 `MajorPeriodCalculator` / `tyme4ts`
 *   `ChildLimit` 同源（`IMPLEMENTED_CALCULATION_CONVENTIONS.qiyunMethod`）。
 * - 四柱盘无出生时刻故不能推起运虚岁（`ageKnown: false`，`startAge`/`endAge` 恒为 `null`）；
 *   缺性别时 fail closed 返回 `null`，绝不猜性别。
 */

import { dayunDirectionOf, stepDayunGanZhi } from "../chart/MajorPeriodCalculator.ts";
import type { FourPillars, StemBranchPair } from "../chart/types.ts";
import {
	type BranchOccurrence,
	buildBranchOccurrence,
	buildStemOccurrence,
	type ChartSnapshot,
	type StemOccurrence,
} from "./chart-snapshot.ts";

export { dayunDirectionOf };

export interface DerivedDayunStep {
	/** 第几步大运，1 起。 */
	index: number;
	/** 该步起运虚岁；仅四柱无出生时刻时为 null。 */
	startAge: number | null;
	/** 该步止运虚岁；仅四柱无出生时刻时为 null。 */
	endAge: number | null;
	/** 大运干支两字，例如 `"壬午"`。 */
	ganZhi: string;
	stem: StemOccurrence;
	branch: BranchOccurrence;
}

export interface DerivedDayunSequence {
	basis: "birth" | "four-pillars";
	direction: "forward" | "backward";
	ageKnown: boolean;
	startAge: number | null;
	startAgeExact: number | null;
	steps: DerivedDayunStep[];
}

function assertStepCount(stepCount: number): void {
	if (!Number.isInteger(stepCount) || stepCount < 1) {
		throw new RangeError(`stepCount must be a positive integer; got ${stepCount}`);
	}
}

/**
 * 从显式四柱与性别推排 `stepCount`（默认 8）步大运干支与十神/藏干出现位置。
 * 因无出生时刻，起运虚岁及各步年龄恒为 `null`、`ageKnown` 恒为 `false`。
 */
export function deriveFourPillarsDayunSequence(
	fourPillars: Pick<FourPillars, "year" | "month" | "day" | "hour" | "dayMaster">,
	gender: "male" | "female",
	stepCount = 8,
): DerivedDayunSequence {
	assertStepCount(stepCount);
	const direction = dayunDirectionOf(fourPillars.year.stem, gender);
	const steps: DerivedDayunStep[] = [];
	for (let i = 1; i <= stepCount; i++) {
		const { stem, branch } = stepDayunGanZhi(
			fourPillars.month.stem,
			fourPillars.month.branch,
			direction,
			i,
		);
		const slot = `dayun.${i}`;
		steps.push({
			index: i,
			startAge: null,
			endAge: null,
			ganZhi: `${stem}${branch}`,
			stem: buildStemOccurrence(slot, stem, fourPillars.dayMaster),
			branch: buildBranchOccurrence(slot, branch, fourPillars.dayMaster),
		});
	}
	return {
		basis: "four-pillars",
		direction,
		ageKnown: false,
		startAge: null,
		startAgeExact: null,
		steps,
	};
}

function pillarPairOf(
	snapshot: ChartSnapshot,
	key: "year" | "month" | "day" | "hour",
): StemBranchPair {
	const pillar = snapshot.pillars.find((entry) => entry.pillar === key);
	if (pillar === undefined) {
		throw new Error(`ChartSnapshot is missing '${key}' pillar`);
	}
	return {
		stem: pillar.stem.stem,
		branch: pillar.branch.branch,
		ganZhi: `${pillar.stem.stem}${pillar.branch.branch}`,
	};
}

/**
 * 从 `ChartSnapshot` 投影确定性大运序列：
 * - `inputKind === "birth"` 且 `luck !== null`：直接投影快照里的大运（带精确起运年龄），截取前 `stepCount` 步。
 * - `inputKind === "birth"` 且 `luck === null`：返回 `null`（fail closed，不降级伪造）。
 * - `inputKind === "four-pillars"`：若无 `gender` 返回 `null`（fail closed，绝不猜性别）；否则按四柱与性别推排。
 */
export function deriveDayunSequenceFromSnapshot(
	snapshot: ChartSnapshot,
	stepCount = 8,
): DerivedDayunSequence | null {
	assertStepCount(stepCount);
	if (snapshot.inputKind === "birth") {
		if (snapshot.luck === null) return null;
		return {
			basis: "birth",
			direction: snapshot.luck.direction,
			ageKnown: true,
			startAge: snapshot.luck.startAge,
			startAgeExact: snapshot.luck.startAgeExact,
			steps: snapshot.luck.dayun.slice(0, stepCount).map((dayun) => ({
				index: dayun.index,
				startAge: dayun.startAge,
				endAge: dayun.endAge,
				ganZhi: `${dayun.stem.stem}${dayun.branch.branch}`,
				stem: dayun.stem,
				branch: dayun.branch,
			})),
		};
	}
	if (snapshot.gender === undefined) return null;
	return deriveFourPillarsDayunSequence(
		{
			year: pillarPairOf(snapshot, "year"),
			month: pillarPairOf(snapshot, "month"),
			day: pillarPairOf(snapshot, "day"),
			hour: pillarPairOf(snapshot, "hour"),
			dayMaster: snapshot.dayMaster,
		},
		snapshot.gender,
		stepCount,
	);
}
