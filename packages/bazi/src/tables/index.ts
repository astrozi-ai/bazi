/**
 * `@iching/bazi` 事实表层 —— 关系表之外的原文事实表。
 *
 * 收在这里的每一张表都满足三件事：它是**事实**（不是策略）、它导出 `sourceRef`
 * 指向原文章节、它在 `../relations/upstream-diff.test.ts` 里声明了上游对应物或
 * `no_upstream`。与上游互相矛盾的成员不进这里，走 `../relations/contested.ts`。
 *
 * 判定（哪一族反生反克成立、谁比谁强、开库与否）都不在这里：那是 school 的事。
 *
 * 例外：神煞目录（`./shensha.ts`）和岁运神煞目录（`./shensha-luck.ts`）是一条神煞一个出处，
 * 每条自带 `sourceRef`，不进 `CORE_FACT_TABLE_SOURCES`，由各自的测试逐条核对。
 */

export {
	STEM_FOUR_CLASH_PAIRS,
	STEM_FOUR_CLASH_SOURCE,
	STEM_WITHOUT_CLASH,
	getStemFourClash,
	isStemFourClash,
} from "./stem-clash.ts";

export {
	FIVE_ELEMENT_REVERSE_SOURCE,
	REVERSE_CYCLE_ENTRIES,
	REVERSE_CYCLE_LABELS,
	reverseCycleFor,
} from "./five-elements.ts";
export type { ReverseCycleEntry, ReverseCycleKind } from "./five-elements.ts";

export {
	MONTH_STRENGTH_SOURCE,
	MONTH_STRENGTH_STATES,
	monthElementOf,
	monthStrengthStates,
} from "./month-strength.ts";
export type { MonthStrengthState } from "./month-strength.ts";

export {
	BRANCH_CLASSES,
	BRANCH_CLASS_MEMBERS,
	BRANCH_CLASS_SOURCE,
	BRANCH_CLASS_TABLE,
	branchClassOf,
	isBranchClass,
} from "./branch-class.ts";
export type { BranchClass } from "./branch-class.ts";

import {
	ELEMENT_FORM_QI_SOURCE,
	ELEMENT_IMAGERY_SOURCE,
	FIVE_ELEMENT_CYCLE_SOURCE,
	type TableSourceRef,
	YIN_YANG_SOURCE,
} from "@iching/core";
import { sourceRef as KONG_WANG_SOURCE } from "../algorithms/kong-wang.ts";
import { BRANCH_HARM_INJURY_SOURCE } from "./branch-harm-injury.ts";
import { BRANCH_CLASS_SOURCE } from "./branch-class.ts";
import { FIVE_ELEMENT_REVERSE_SOURCE } from "./five-elements.ts";
import { MONTH_STRENGTH_SOURCE } from "./month-strength.ts";

import { STEM_FOUR_CLASH_SOURCE } from "./stem-clash.ts";

/**
 * 本层和 `@iching/core` 原语表的出处清单。`upstream-diff.test.ts` 按这张清单逐条核对：每张表
 * 要么有上游对应物并逐字相同（或登记差异），要么声明 `no_upstream` 并给理由。
 */
export const CORE_FACT_TABLE_SOURCES: Readonly<Record<string, TableSourceRef>> = {
	stemFourClash: STEM_FOUR_CLASH_SOURCE,
	yinYang: YIN_YANG_SOURCE,
	fiveElementCycle: FIVE_ELEMENT_CYCLE_SOURCE,
	elementImagery: ELEMENT_IMAGERY_SOURCE,
	elementFormQi: ELEMENT_FORM_QI_SOURCE,
	fiveElementReverse: FIVE_ELEMENT_REVERSE_SOURCE,
	monthStrength: MONTH_STRENGTH_SOURCE,
	branchClass: BRANCH_CLASS_SOURCE,
	branchHarmInjury: BRANCH_HARM_INJURY_SOURCE,
	kongWang: KONG_WANG_SOURCE,
};

export {
	BRANCH_HARM_INJURIES,
	BRANCH_HARM_INJURY_SOURCE,
	getBranchHarmInjuries,
} from "./branch-harm-injury.ts";
export type { BranchHarmInjury } from "./branch-harm-injury.ts";

export {
	SHEN_SHA_CATALOG,
	SHEN_SHA_DROPPED,
	SHEN_SHA_LUCK_ONLY,
	SHEN_SHA_NEEDS_GENDER,
	SHEN_SHA_PILLARS,
	defaultMethodsOf,
	getShenShaEntry,
	getShenShaHits,
	getShenShaHitsByMethod,
	hasShenSha,
} from "./shensha.ts";
export type {
	ShenShaChart,
	ShenShaComponent,
	ShenShaEntry,
	ShenShaGanZhi,
	ShenShaHit,
	ShenShaMethod,
	ShenShaPillar,
	ShenShaQueryOptions,
	ShenShaStatus,
	ShenShaTarget,
} from "./shensha.ts";
export {
	LUCK_COLUMNS,
	LUCK_NOT_APPLICABLE,
	LUCK_SHEN_SHA_CATALOG,
	LUCK_SHEN_SHA_NEEDS_GENDER,
	getLuckShenShaEntry,
	getLuckShenShaHits,
	getLuckShenShaHitsByMethod,
} from "./shensha-luck.ts";
export type {
	LuckColumn,
	LuckPillarInput,
	LuckShenShaEntry,
	LuckShenShaHit,
	LuckShenShaMethod,
	LuckShenShaQueryOptions,
} from "./shensha-luck.ts";
