/**
 * 八字排盘 view-model 的类型。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/types.ts` 与 AstroZi `packages/shared/src/domain/bazi/paipan/types.ts`
 * 合并（地基方案阶段 2）。与两处来源的差异：
 * - 没有「推算大运」（projected）：大运就是引擎给的 12 步。
 * - 干支作用只有条目（类型、成员、五行、标签），不带解说、教学文字和摘要句；那是应用内容。
 * - 神煞只有名字，不做显示清洗；大运、流年两列只列岁运神煞目录里的条目（#453）。
 *
 * 一份纯 JSON 的投影：主表（流年 / 大运 / 年 / 月 / 日 / 时 × 主星、天干、地支、藏干、星运、旺衰、纳音、神煞、起运）
 * 与每个可选年份的大运 / 流年 / 流月行。渲染端只读它，不调引擎。
 */
import type { BranchName, ElementName, StemName } from "@iching/core";
import type { LongevityState } from "../chart/longevityStates.ts";
import type { TenGodType } from "../core-types.ts";
import type { MonthStrengthState } from "../tables/month-strength.ts";

export const BAZI_PAIPAN_VIEW_VERSION = 1 as const;

/** 表上任何没有值的格子印的占位符（起运前的大运列）。 */
export const PAIPAN_PLACEHOLDER = "-" as const;
export type PaipanPlaceholder = typeof PAIPAN_PLACEHOLDER;

export interface BuildBaziPaipanViewOptions {
	/** 「今天」的年、月：渲染端拿来定默认选中年和当前流月；view 不读系统时钟。 */
	referenceYear: number;
	referenceMonth: number;
	/**
	 * 只算这几个公历年（含两端）的 `years` 行和对应的大运、流年干支作用层，其余整份照旧（#651）。不给就算全部可选年份。
	 * 必须落在全部可选年份里（出生年到最后一步大运 startYear + 9；出生年起 120 年内一定在里面），越界即抛错，不夹取。
	 */
	years?: BaziPaipanYearWindow;
}

/** 一段连续的公历年，含两端。 */
export interface BaziPaipanYearWindow {
	from: number;
	to: number;
}

export interface BaziPaipanGanZhi {
	stem: StemName;
	branch: BranchName;
}

export interface BaziPaipanHiddenStem {
	stem: StemName;
	tenGod: TenGodType;
	element: ElementName;
}

/** 主表的一列，不含神煞。 */
export interface BaziPaipanPillarColumn {
	stem: StemName | PaipanPlaceholder;
	branch: BranchName | PaipanPlaceholder;
	stemElement: ElementName | null;
	branchElement: ElementName | null;
	/** 主星：天干对日主的十神，日柱为「日主」。 */
	mainStar: TenGodType | "日主" | PaipanPlaceholder;
	/** 藏干及其十神；占位列为空。 */
	hiddenStems: BaziPaipanHiddenStem[];
	/** 星运：日主在本列地支的十二长生。 */
	lifeStage: LongevityState | PaipanPlaceholder;
	/** 旺衰：本列天干五行对原局月令的旺相休囚死。 */
	strength: MonthStrengthState | PaipanPlaceholder;
	naYin: string;
}

export type BaziPaipanNatalKey = "year" | "month" | "day" | "hour";
export type BaziPaipanColumnKey = "liunian" | "dayun" | BaziPaipanNatalKey;

/** 每列的神煞名（目录原名，不清洗）。 */
export type BaziPaipanShenSha = Record<BaziPaipanColumnKey, string[]>;

/** 起运行：整数岁、月与换运年尾数、月，以及表上原样印的两段文字。 */
export interface BaziPaipanQiyun {
	years: number;
	months: number;
	changeYearDigit: number;
	changeMonth: number;
	/** 例如「7岁2个月」。 */
	ageText: string;
	/** 例如「逢7字年8月换大运」。 */
	changeText: string;
}

export interface BaziPaipanTable {
	natal: Record<BaziPaipanNatalKey, BaziPaipanPillarColumn>;
	/** 原局四柱神煞（`tables.getShenShaHits`），不随所选年份变。 */
	natalShenSha: Record<BaziPaipanNatalKey, string[]>;
	/** 引擎 12 步大运，各一列，`fortune.dayun` 同序。 */
	dayunColumns: BaziPaipanPillarColumn[];
	qiyun: BaziPaipanQiyun;
}

/** 所选年份落在哪一步大运（`dayunColumns` 下标）；起运前为 none。 */
export type BaziPaipanDayunRef = { kind: "period"; index: number } | { kind: "none" };

/** 每个干、支的五行与十神（支的十神取本气藏干）。 */
export interface BaziPaipanGlyphs {
	stems: Record<StemName, { element: ElementName; tenGod: TenGodType }>;
	branches: Record<BranchName, { element: ElementName; tenGod: TenGodType }>;
}

export interface BaziPaipanFortuneDayun extends BaziPaipanGanZhi {
	/** `startYear` 那年的虚岁，与该年流年格的 `age` 相同。 */
	startAge: number;
	/** `startYear + 9` 那年的虚岁。 */
	endAge: number;
	/** 这步大运在表上占的第一个公历年；占 `startYear..startYear + 9`。 */
	startYear: number;
}

export interface BaziPaipanFortune {
	/** 小运格：出生年到第一步大运前一年（1 岁到 endAge 岁）；第一步大运在出生年起时为 null。 */
	xiaoyun: { label: string; startAge: 1; endAge: number } | null;
	firstDayunStartYear: number;
	/** 引擎给的 12 步大运。 */
	dayun: BaziPaipanFortuneDayun[];
}

export interface BaziPaipanLiuyue extends BaziPaipanGanZhi {
	month: number;
	solarTerm: string;
	/** 起这个月的节的公历月日，`M/D`。 */
	dateStr: string;
}

export interface BaziPaipanYear {
	year: number;
	/** year - birthYear + 1，两张表印的岁数。 */
	age: number;
	/** 这一年的干支（流年格）。 */
	ganZhi: BaziPaipanGanZhi;
	table: {
		liunian: BaziPaipanPillarColumn;
		dayun: BaziPaipanDayunRef;
		/** 流年、大运两列的神煞（`tables.getLuckShenShaHits`，#453）。 */
		shenSha: { liunian: string[]; dayun: string[] };
	};
	liuyue: BaziPaipanLiuyue[];
	/** `interactions.liunian` 的键：「大运干支/流年干支」，起运前大运为「-」。 */
	interactionKey: string;
	/** `interactions.dayun` 的键：大运干支，起运前为「-」。 */
	dayunInteractionKey: string;
}

// ===== 干支作用 =====

export type BaziPaipanInteractionLayerKey =
	| "original_chart"
	| "dayun_activation"
	| "liunian_trigger";
export type BaziPaipanInteractionLevel = "heavenly_stem" | "same_pillar_hidden" | "earthly_branch";
export type BaziPaipanInteractionType =
	| "stem_combination"
	| "same_pillar_hidden_combination"
	| "branch_punishment"
	| "branch_clash"
	| "branch_destruction"
	| "branch_absolute"
	| "branch_piercing"
	| "branch_six_combination"
	| "branch_hidden_harmony"
	| "branch_partial_three_combination"
	| "branch_arch_combination"
	| "branch_three_combination"
	| "branch_three_gathering";

/** 干支作用里的一柱：id 即列键。 */
export interface BaziPaipanInteractionNode extends BaziPaipanGanZhi {
	id: BaziPaipanColumnKey;
}

/** 一条干支作用：成员按柱的先后排，标签是成员字加 relations 的关系名（和五行）。 */
export interface BaziPaipanInteractionItem {
	id: string;
	type: BaziPaipanInteractionType;
	label: string;
	nodeIds: BaziPaipanColumnKey[];
	relationLevel: BaziPaipanInteractionLevel;
	/** 关系给出五行时才有（合、半合、拱合、三合、三会、暗合化神）。 */
	element?: ElementName;
}

/** 所有层共用的节点与条目，各存一次；层只存下标。 */
export interface BaziPaipanInteractionPool {
	nodes: BaziPaipanInteractionNode[];
	items: BaziPaipanInteractionItem[];
}

export interface BaziPaipanInteractionLayerRef {
	key: BaziPaipanInteractionLayerKey;
	nodes: number[];
	items: number[];
}

/**
 * 按变化来源拆开：原局层一盘一份，大运层随所选年的大运变，流年层随（大运，流年）变。
 */
export interface BaziPaipanInteractions {
	pool: BaziPaipanInteractionPool;
	original: BaziPaipanInteractionLayerRef;
	/** 键为 `BaziPaipanYear.dayunInteractionKey`。 */
	dayun: Record<string, BaziPaipanInteractionLayerRef>;
	/** 键为 `BaziPaipanYear.interactionKey`。 */
	liunian: Record<string, BaziPaipanInteractionLayerRef>;
}

export interface BaziPaipanView {
	version: typeof BAZI_PAIPAN_VIEW_VERSION;
	reference: { year: number; month: number };
	birthYear: number;
	gender: "male" | "female";
	dayMaster: { stem: StemName; element: ElementName };
	/**
	 * 算了的年份，含两端；`years[i].year === yearRange.from + i`。不传 `years` 时是全部可选年份：出生年到最后一步大运
	 * startYear + 9；传了就是那一段。全部可选年份总能从 `birthYear` 与 `fortune.dayun` 读出。
	 */
	yearRange: { from: number; to: number };
	table: BaziPaipanTable;
	fortune: BaziPaipanFortune;
	glyphs: BaziPaipanGlyphs;
	years: BaziPaipanYear[];
	interactions: BaziPaipanInteractions;
}

// ===== 选中一年 =====

export interface BaziPaipanResolvedLayer {
	key: BaziPaipanInteractionLayerKey;
	nodes: BaziPaipanInteractionNode[];
	items: BaziPaipanInteractionItem[];
}

export type BaziPaipanSummaryGroupKey =
	| "original_stems"
	| "original_branches"
	| "original_pillars"
	| "dayun_trigger"
	| "liunian_trigger";

export interface BaziPaipanSummaryGroup {
	key: BaziPaipanSummaryGroupKey;
	layer: BaziPaipanInteractionLayerKey;
	itemIds: string[];
}

/** 选中一年时排盘页要显示的一切，只靠查表得到。 */
export interface BaziPaipanSelection {
	year: BaziPaipanYear;
	columns: Record<BaziPaipanColumnKey, BaziPaipanPillarColumn>;
	shenSha: BaziPaipanShenSha;
	qiyun: BaziPaipanQiyun;
	interactions: { layers: BaziPaipanResolvedLayer[]; summaryGroups: BaziPaipanSummaryGroup[] };
}
