/**
 * 干支作用的条目：哪几柱成了什么关系。关系一律问 `../relations/`（本仓唯一关系 authority），本文件不立任何关系表、
 * 也不立按字对的标签表；标签 = 成员字（按柱的先后）+ 关系名 + relations 给出的五行。
 *
 * 自 AstroZi `packages/shared/src/domain/bazi/iching-paipan/interaction-rules.ts` 改写（地基方案阶段 2）。差异：
 * - 「绝」问 relations 的 `isBranchAbsolute`（寅酉、卯申、午亥、子巳，双向互绝；书第十章二，导出件第 1038–1046 行）。
 *   作者 2026-12-03 定排盘可以列绝（author_guidance: AstroZi, 2026-12-03「排盘可以放」）。上游的有向十二条没有书源，不取。
 * - 去掉按字对的标签表（`STEM_PAIR_LABELS`、`BRANCH_PAIR_LABELS`）与解说字段（detail、sourceLabels、tone、explanation）。
 * - 穿与害在 relations 里是同一张表（`isPiercing` 即 `isHarm`），只记一次，记作穿。
 * - 半合与拱分开：两支含三合局中神（`getBranchThreeCombination(...).members[1]`）为半合，缺中神为拱合。
 *   出处见 `./source-refs.ts` 的 `half-vs-arch`（第六章五，经研究稿 §2 L1.branch.trine）。三支齐时两支的半合、拱合
 *   照样各记一条（沿 AstroZi；blind8s 的 L1 节点此时只记三合，那是流派节点的口径）。
 */
import { type BranchName, ELEMENTS, type ElementName, type StemName } from "@iching/core";
import {
	getBranchThreeCombination,
	isBranchHiddenHarmony,
	isClash,
	isDestruction,
	isPartialThreeCombination,
	isPiercing,
	isPunishment,
	isSixCombination,
	isThreeCombination,
	isThreeGathering,
	stemHiddenHarmony,
} from "../relations/branch-relations.ts";
import { isBranchAbsolute } from "../relations/branch-absolute.ts";
import { isStemCombination } from "../relations/stem-relations.ts";
import type {
	BaziPaipanColumnKey,
	BaziPaipanInteractionItem,
	BaziPaipanInteractionLevel,
	BaziPaipanInteractionType,
} from "./types.ts";
import { BaziPaipanViewError } from "./validate.ts";

export interface InteractionColumn {
	id: BaziPaipanColumnKey;
	stem: StemName;
	branch: BranchName;
}

/** 关系名：只是每一类关系的叫法，不按字对分。 */
const RELATION_NAME: Readonly<Record<BaziPaipanInteractionType, string>> = {
	stem_combination: "合",
	same_pillar_hidden_combination: "暗合",
	branch_punishment: "刑",
	branch_clash: "冲",
	branch_destruction: "破",
	branch_absolute: "绝",
	branch_piercing: "穿",
	branch_six_combination: "六合",
	branch_hidden_harmony: "暗合",
	branch_partial_three_combination: "半合",
	branch_arch_combination: "拱合",
	branch_three_combination: "三合",
	branch_three_gathering: "三会",
};

/** 同一支两柱相刑（辰午酉亥）叫自刑。 */
const SELF_PUNISHMENT_NAME = "自刑";

function toElement(value: string): ElementName {
	const element = ELEMENTS.find((candidate) => candidate === value);
	if (element === undefined)
		throw new BaziPaipanViewError(`relations returned a non-element ${value}`);
	return element;
}

interface RelationHit {
	type: BaziPaipanInteractionType;
	name: string;
	element?: ElementName;
}

function hit(type: BaziPaipanInteractionType, element?: string): RelationHit {
	return {
		type,
		name: RELATION_NAME[type],
		...(element === undefined ? {} : { element: toElement(element) }),
	};
}

function itemOf(
	relation: RelationHit,
	level: BaziPaipanInteractionLevel,
	members: readonly InteractionColumn[],
	chars: string,
): BaziPaipanInteractionItem {
	return {
		id: `${relation.type}:${members.map((member) => member.id).join(":")}`,
		type: relation.type,
		label: `${chars}${relation.name}${relation.element ?? ""}`,
		nodeIds: members.map((member) => member.id),
		relationLevel: level,
		...(relation.element === undefined ? {} : { element: relation.element }),
	};
}

type BranchPairRule = (left: BranchName, right: BranchName) => RelationHit | null;

const punishment: BranchPairRule = (left, right) => {
	if (!isPunishment(left, right)) return null;
	return left === right
		? { ...hit("branch_punishment"), name: SELF_PUNISHMENT_NAME }
		: hit("branch_punishment");
};
const clash: BranchPairRule = (left, right) => (isClash(left, right) ? hit("branch_clash") : null);
const destruction: BranchPairRule = (left, right) =>
	isDestruction(left, right) ? hit("branch_destruction") : null;
const absolute: BranchPairRule = (left, right) =>
	isBranchAbsolute(left, right) ? hit("branch_absolute") : null;
const piercing: BranchPairRule = (left, right) =>
	isPiercing(left, right) ? hit("branch_piercing") : null;
const hiddenHarmony: BranchPairRule = (left, right) =>
	isBranchHiddenHarmony(left, right) ? hit("branch_hidden_harmony") : null;

const sixCombination: BranchPairRule = (left, right) => {
	const element = isSixCombination(left, right);
	return element === null ? null : hit("branch_six_combination", element);
};

/** 半合（含中神）或拱合（缺中神）；中神是 relations 三合表成员序的第二位。 */
const partialThree: BranchPairRule = (left, right) => {
	const partial = isPartialThreeCombination(left, right);
	if (partial === null) return null;
	const middle = getBranchThreeCombination(left)?.members[1];
	if (middle === undefined)
		throw new BaziPaipanViewError(`relations gave no 三合 middle branch for ${left}`);
	const half = left === middle || right === middle;
	return hit(
		half ? "branch_partial_three_combination" : "branch_arch_combination",
		partial.element,
	);
};

const BRANCH_PAIR_RULES: readonly BranchPairRule[] = [
	punishment,
	clash,
	destruction,
	absolute,
	piercing,
	sixCombination,
	hiddenHarmony,
	partialThree,
];

function pairsOf<T>(items: readonly T[]): Array<[T, T]> {
	return items.flatMap((left, i) => items.slice(i + 1).map((right): [T, T] => [left, right]));
}

function triplesOf<T>(items: readonly T[]): Array<[T, T, T]> {
	return items.flatMap((first, i) =>
		pairsOf(items.slice(i + 1)).map(([second, third]): [T, T, T] => [first, second, third]),
	);
}

/** 两柱天干五合。 */
function stemPairItems(
	left: InteractionColumn,
	right: InteractionColumn,
): BaziPaipanInteractionItem[] {
	const element = isStemCombination(left.stem, right.stem);
	if (element === null) return [];
	return [
		itemOf(
			hit("stem_combination", element),
			"heavenly_stem",
			[left, right],
			`${left.stem}${right.stem}`,
		),
	];
}

/** 两柱地支：刑、冲、破、绝、穿、六合、暗合、半合、拱合。 */
function branchPairItems(
	left: InteractionColumn,
	right: InteractionColumn,
): BaziPaipanInteractionItem[] {
	const chars = `${left.branch}${right.branch}`;
	return BRANCH_PAIR_RULES.flatMap((rule) => {
		const relation = rule(left.branch, right.branch);
		return relation === null ? [] : [itemOf(relation, "earthly_branch", [left, right], chars)];
	});
}

/** 三柱地支：三合、三会。 */
function tripleItems(
	members: [InteractionColumn, InteractionColumn, InteractionColumn],
): BaziPaipanInteractionItem[] {
	const [a, b, c] = members;
	const chars = `${a.branch}${b.branch}${c.branch}`;
	const combination = isThreeCombination(a.branch, b.branch, c.branch);
	const gathering = isThreeGathering(a.branch, b.branch, c.branch);
	return [
		...(combination === null
			? []
			: [itemOf(hit("branch_three_combination", combination), "earthly_branch", members, chars)]),
		...(gathering === null
			? []
			: [
					itemOf(
						hit("branch_three_gathering", gathering.element),
						"earthly_branch",
						members,
						chars,
					),
				]),
	];
}

/** 同柱天干与地支本气暗合（`relations.stemHiddenHarmony`）。 */
function samePillarItems(column: InteractionColumn): BaziPaipanInteractionItem[] {
	return stemHiddenHarmony(column.stem, column.branch).harmonies.map((harmony) => ({
		...itemOf(
			hit("same_pillar_hidden_combination", harmony.result),
			"same_pillar_hidden",
			[column],
			`${column.stem}${column.branch}`,
		),
		id: `same_pillar_hidden_combination:${column.id}:${harmony.hiddenStem}`,
	}));
}

/** 原局层：四柱两两、同柱暗合、三柱三合三会。 */
export function originalItems(natal: readonly InteractionColumn[]): BaziPaipanInteractionItem[] {
	const pairs = pairsOf(natal);
	return [
		...pairs.flatMap(([left, right]) => stemPairItems(left, right)),
		...natal.flatMap(samePillarItems),
		...pairs.flatMap(([left, right]) => branchPairItems(left, right)),
		...triplesOf(natal).flatMap(tripleItems),
	];
}

/** 岁运层：加进来的一柱对已有各柱两两，再加含它的三柱组合。 */
export function overlayItems(
	overlay: InteractionColumn,
	targets: readonly InteractionColumn[],
): BaziPaipanInteractionItem[] {
	const pairs = targets.flatMap((target) => [
		...stemPairItems(overlay, target),
		...branchPairItems(overlay, target),
	]);
	const triples = triplesOf([overlay, ...targets]).filter(([first]) => first === overlay);
	return [...pairs, ...triples.flatMap(tripleItems)];
}
