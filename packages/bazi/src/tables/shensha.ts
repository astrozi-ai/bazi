/**
 * 神煞目录（#442）：「哪一柱带哪个神煞」的确定性查询，逐条带出处。
 *
 * 与本层其它事实表不同，神煞不是一张表一个出处，而是一条查法一个出处，所以不进
 * `CORE_FACT_TABLE_SOURCES`，每条查法自带 `sourceRef` 和原文摘句 `quote`；
 * `shensha.test.ts` 逐条核对摘句确实出现在钉住的原文里。
 *
 * 三种状态：
 *   - `sourced`：查法和起查柱都有出处（或作者已裁定），进默认查询 `getShenShaHits`。
 *     `defaultMethodIds` 列出进默认的查法；缺省为全部查法。其余并列登记的查法要指名才用。
 *   - `contested`：查表有出处，但起查柱（年或日）原文没写定，或几处原文互相矛盾、原文有讹字。
 *     有出处的查法并列登记，不进默认，调用方须指名查法；原文讹乱到无法成表的，查法为空。
 *   - `unresolved`：钉住的原文里找不到。不进默认，不给查法，等作者裁定。
 *
 * 出处：《八字命稿精要》导出件（`docs/sources/bazi-minggao-jingyao-export-20260914.txt`）、
 * 《三命通会》作者附件全文按卷章拆分（`docs/sources/sanming-tonghui/`，2026-12-01），
 * 维基文库固定修订逐字摘录（`docs/sources/shensha-wikisource-excerpt-20261203.txt`：《渊海子平》、
 * 四库本《协纪辨方书》《三命通会》，#453、#489；`docs/sources/shensha-wikisource-excerpt-20261204.txt`：四库本
 * 《星学大成》卷一、卷三，《五行精纪》，四库本《三命通会》卷三补段，旁证简体录入本《张果星宗》《神峰通考》），
 * 以及作者裁定 author_guidance（2026-12-01 八条分歧「全按建议」，见 #442）。只出「哪柱带哪个神煞」，
 * 不出吉凶断语；岁运神煞（含白虎）另开单 #453。
 * AstroZi 旧表只当待核对清单，不是出处。
 */
import {
	type BranchName,
	type ElementName,
	type StemName,
	type TableSourceRef,
	tableSourceRef,
} from "@iching/core";
import { NAYIN_ELEMENTS, NAYIN_TABLE } from "../chart/constants.ts";
import {
	getLuPosition,
	getYangRenPosition,
	getYinRenPosition,
} from "../relations/branch-relations.ts";
import { BRANCH_CLASS_MEMBERS, type BranchClass, branchClassOf } from "./branch-class.ts";

/** 柱位：年、月、日、时。口径与空亡的 `by` 一致。 */
export type ShenShaPillar = "Y" | "M" | "D" | "H";
export const SHEN_SHA_PILLARS: readonly ShenShaPillar[] = ["Y", "M", "D", "H"];

export interface ShenShaGanZhi {
	readonly stem: StemName;
	readonly branch: BranchName;
}
export interface ShenShaChart {
	readonly Y: ShenShaGanZhi;
	readonly M: ShenShaGanZhi;
	readonly D: ShenShaGanZhi;
	readonly H: ShenShaGanZhi;
	/** 只有元辰要用（阳男阴女、阴男阳女）；缺省时查元辰报错。 */
	readonly gender?: "male" | "female";
}

/** 查法推出的目标：天干或地支。 */
export type ShenShaTarget = StemName | BranchName;

export type ShenShaStatus = "sourced" | "contested" | "unresolved";
/** 神煞落在该柱的天干、地支，还是整柱干支（如魁罡、十恶大败、天赦这类日柱）。 */
export type ShenShaComponent = "stem" | "branch" | "pillar";

export interface ShenShaMethod {
	readonly id: string;
	/** 以哪一柱起查；按地支本身分类、按日柱干支成对查的为 null。 */
	readonly by: ShenShaPillar | null;
	readonly sourceRef: TableSourceRef;
	/** 原文摘句，逐字；测试核对它出现在 `sourceFile` 里（忽略换行）。 */
	readonly quote: readonly string[];
	/** 摘句所在文件，相对仓库根。 */
	readonly sourceFile: string;
	/** 命中时落在天干、地支还是整柱；天德按月既有落干也有落支，给函数。 */
	readonly on: ShenShaComponent | ((chart: ShenShaChart, pos: ShenShaPillar) => ShenShaComponent);
	/** 该柱是否带此神煞。 */
	readonly hitAt: (chart: ShenShaChart, pos: ShenShaPillar) => boolean;
	/**
	 * 按起查柱推出目标干支的查法：`hitAt` 就是看该柱天干或地支在不在其中。
	 * 岁运神煞（`./shensha-luck.ts`，#453）拿它对大运、流年的干支，不另抄一份表。
	 * 只看日柱整柱、要三干齐见的查法没有它。
	 */
	readonly targets?: (chart: ShenShaChart) => readonly ShenShaTarget[];
}

export interface ShenShaEntry {
	readonly name: string;
	readonly status: ShenShaStatus;
	readonly methods: readonly ShenShaMethod[];
	/** `sourced` 条目进默认查询的查法 id；缺省为全部查法。 */
	readonly defaultMethodIds?: readonly string[];
	/** 争议点或缺出处的原因，给作者裁定用。 */
	readonly note: string;
}

export interface ShenShaHit {
	readonly name: string;
	readonly pos: ShenShaPillar;
	readonly by: ShenShaPillar | null;
	/** 落在该柱的天干、地支，还是整柱。 */
	readonly on: ShenShaComponent;
	readonly method: string;
	readonly sourceRef: TableSourceRef;
}

// ---------------------------------------------------------------- 出处

const BOOK_FILE = "docs/sources/bazi-minggao-jingyao-export-20260914.txt";
const SMTH_DOCUMENT = "《三命通会》（作者 2026-12-01 附件全文，按卷章拆分）";
const SMTH_DIR = "docs/sources/sanming-tonghui";

function smth(
	file: string,
	locator: string,
	note: string,
): Pick<ShenShaMethod, "sourceRef" | "sourceFile"> {
	return {
		sourceFile: `${SMTH_DIR}/${file}`,
		sourceRef: {
			document: SMTH_DOCUMENT,
			locator,
			note,
			upstream: {
				kind: "no_upstream",
				reason:
					"AstroZi 旧神煞表（packages/bazi-core/src/algorithms/shensha.ts）没有任何出处，只当待核对清单；本条直接按《三命通会》原文建表。",
			},
		},
	};
}

function book(
	locator: string,
	note: string,
	reason: string,
): Pick<ShenShaMethod, "sourceRef" | "sourceFile"> {
	return {
		sourceFile: BOOK_FILE,
		sourceRef: tableSourceRef(locator, note, { kind: "no_upstream", reason }),
	};
}

/** 维基文库固定修订（oldid）逐字摘录（#453 校对裁定、#489；格式同 #357）。 */
export const WIKI_EXCERPT = "docs/sources/shensha-wikisource-excerpt-20261203.txt";
/** 摘录文件的 SHA-256，同 `docs/sources/README.md` 所记；改摘录要同时改这里。 */
export const WIKI_EXCERPT_SHA256 =
	"摘要不随公开副本附带，可按 WIKI_DOCUMENTS 所列维基文库 oldid 核对原文";
/** 第二份维基文库固定修订摘录（2026-12-04，#489、#453）：天喜、红鸾、国印贵人，白虎纳音一说，宅墓煞等。 */
export const WIKI_EXCERPT_1204 = "docs/sources/shensha-wikisource-excerpt-20261204.txt";
/** 第二份摘录的 SHA-256，同 `docs/sources/README.md` 所记；改摘录要同时改这里。 */
export const WIKI_EXCERPT_1204_SHA256 =
	"摘要不随公开副本附带，可按 WIKI_DOCUMENTS 所列维基文库 oldid 核对原文";
/** 钉住的维基文库摘录与各自的 SHA-256，供逐字核对。 */
export const WIKI_EXCERPTS: readonly { readonly file: string; readonly sha256: string }[] = [
	{ file: WIKI_EXCERPT, sha256: WIKI_EXCERPT_SHA256 },
	{ file: WIKI_EXCERPT_1204, sha256: WIKI_EXCERPT_1204_SHA256 },
];
/** 摘录里各书的版本：维基文库页与固定修订号。 */
export const WIKI_DOCUMENTS = {
	渊海子平: "《渊海子平》（维基文库本 oldid=2593607；页标 No source，所据版本不明）",
	协纪卷三: "《钦定协纪辨方书》（四库全书本，维基文库卷三 oldid=787338）",
	协纪卷五: "《钦定协纪辨方书》（四库全书本，维基文库卷五 oldid=787341）",
	三命通会卷三: "《三命通会》（四库全书本，维基文库卷三 oldid=657369）",
	三命通会卷三补: "《三命通会》（四库全书本，维基文库卷三 oldid=657369）",
	星学大成卷一: "《星学大成》（四库全书本，维基文库卷一 oldid=626726）",
	星学大成卷三: "《星学大成》（四库全书本，维基文库卷三 oldid=784369）",
	五行精纪: "《五行精纪》（维基文库本 oldid=10494296；繁简混排，无四库模板）",
} as const;
export type WikiDocument = keyof typeof WIKI_DOCUMENTS;
/** 各书摘句钉在哪一份摘录里。 */
export const WIKI_EXCERPT_OF: Readonly<Record<WikiDocument, string>> = {
	渊海子平: WIKI_EXCERPT,
	协纪卷三: WIKI_EXCERPT,
	协纪卷五: WIKI_EXCERPT,
	三命通会卷三: WIKI_EXCERPT,
	三命通会卷三补: WIKI_EXCERPT_1204,
	星学大成卷一: WIKI_EXCERPT_1204,
	星学大成卷三: WIKI_EXCERPT_1204,
	五行精纪: WIKI_EXCERPT_1204,
};

function wiki(
	document: WikiDocument,
	locator: string,
	note: string,
): Pick<ShenShaMethod, "sourceRef" | "sourceFile"> {
	const reason = "AstroZi 旧神煞表没有任何出处，只当待核对清单；本条按钉住的维基文库原文建表。";
	return {
		sourceFile: WIKI_EXCERPT_OF[document],
		sourceRef: {
			document: WIKI_DOCUMENTS[document],
			locator,
			note,
			upstream: { kind: "no_upstream", reason },
		},
	};
}

/** 只作查表依据、不挂在某条查法上的原文（如纳音长生表）；摘句同样逐字核对（`./shensha-source.test.ts`）。 */
export interface ShenShaTableQuote {
	readonly sourceRef: TableSourceRef;
	readonly sourceFile: string;
	readonly quote: readonly string[];
}

// ---------------------------------------------------------------- 查法构件

type BranchGroup = "申子辰" | "寅午戌" | "巳酉丑" | "亥卯未";
const SANHE_GROUPS: readonly BranchGroup[] = ["申子辰", "寅午戌", "巳酉丑", "亥卯未"];

function groupOf(branch: BranchName): BranchGroup {
	const group = SANHE_GROUPS.find((candidate) => candidate.includes(branch));
	if (group === undefined) throw new Error(`三合无此支：${branch}`);
	return group;
}

type Targeted = Required<Pick<ShenShaMethod, "hitAt" | "targets">>;

/** 按目标干支查：目标由起查柱推出，某柱天干或地支在其中即命中。 */
function toTargets(targets: (chart: ShenShaChart) => readonly ShenShaTarget[]): Targeted {
	return {
		targets,
		hitAt: (chart, pos) => {
			const found = targets(chart);
			return found.includes(chart[pos].stem) || found.includes(chart[pos].branch);
		},
	};
}

/** 以 `by` 柱天干查：命中的地支落在哪柱。 */
function byStem(by: ShenShaPillar, lookup: (stem: StemName) => readonly BranchName[]): Targeted {
	return toTargets((chart) => lookup(chart[by].stem));
}

/** 以 `by` 柱地支所属三合局查。 */
function bySanhe(by: ShenShaPillar, table: Readonly<Record<BranchGroup, BranchName>>): Targeted {
	return toTargets((chart) => [table[groupOf(chart[by].branch)]]);
}

/** 以月支查，目标是天干或地支。 */
function byMonth(table: (month: BranchName) => readonly ShenShaTarget[]): Targeted {
	return toTargets((chart) => table(chart.M.branch));
}

/** 只看日柱干支是否在列。 */
function dayPillarIn(days: readonly string[]): ShenShaMethod["hitAt"] {
	return (chart, pos) => pos === "D" && days.includes(`${chart.D.stem}${chart.D.branch}`);
}

/** 三干都在四柱天干上：命中各干所在柱。 */
function sanQi(group: readonly StemName[]): ShenShaMethod["hitAt"] {
	return (chart, pos) =>
		group.includes(chart[pos].stem) &&
		group.every((stem) => SHEN_SHA_PILLARS.some((p) => chart[p].stem === stem));
}

const BRANCH_ORDER: readonly BranchName[] = [
	"子",
	"丑",
	"寅",
	"卯",
	"辰",
	"巳",
	"午",
	"未",
	"申",
	"酉",
	"戌",
	"亥",
];
function shiftBranch(branch: BranchName, offset: number): BranchName {
	return BRANCH_ORDER[(BRANCH_ORDER.indexOf(branch) + offset + 120) % 12]!;
}

/** 三合查表的年、日两种起查柱：原文只给表，年、日都起查按作者 2026-12-01 裁定（#442 裁定一）。 */
function sanheYD(
	idPrefix: string,
	ref: Pick<ShenShaMethod, "sourceRef" | "sourceFile">,
	quote: readonly string[],
	table: Readonly<Record<BranchGroup, BranchName>>,
): ShenShaMethod[] {
	return (["Y", "D"] as const).map((by) => {
		const basis = by === "Y" ? "以年支起查" : "以日支起查";
		const sourceRef = {
			...ref.sourceRef,
			note: `${ref.sourceRef.note}${basis}按 author_guidance: AstroZi, 2026-12-01（#442 裁定一）。`,
		};
		return {
			id: `${idPrefix}:${by}`,
			by,
			on: "branch" as const,
			quote,
			sourceFile: ref.sourceFile,
			sourceRef,
			...bySanhe(by, table),
		};
	});
}

/** 以年柱、日柱分别起查（干或支），日柱起查按作者 2026-12-01 补充裁定。 */
function yearAndDay(
	kind: "stem" | "branch",
	quote: readonly string[],
	ref: Pick<ShenShaMethod, "sourceRef" | "sourceFile">,
	lookup: (by: "Y" | "D") => Targeted,
): ShenShaMethod[] {
	return (["Y", "D"] as const).map((by) => {
		const basis = by === "Y" ? "以年柱起查" : "以日柱起查";
		const sourceRef = {
			...ref.sourceRef,
			note: `${ref.sourceRef.note}${basis}按 author_guidance: AstroZi, 2026-12-01（#442 补充裁定）。`,
		};
		return {
			id: `${by === "Y" ? "year" : "day"}-${kind}`,
			by,
			on: "branch" as const,
			quote,
			sourceFile: ref.sourceFile,
			sourceRef,
			...lookup(by),
		};
	});
}

/** 纳音五行长生位：卷一「土生申…水生申…火生寅…金生巳…木生亥」（土随水）。临官在长生后三位，胎在前两位。 */
export const NAYIN_CHANGSHENG: Readonly<Record<ElementName, BranchName>> = {
	木: "亥",
	火: "寅",
	土: "申",
	金: "巳",
	水: "申",
};

export const NAYIN_SHENG: ShenShaTableQuote = {
	...smth(
		"juan01/006-释六十甲子性质吉凶.txt",
		"卷一·释六十甲子性质吉凶",
		"纳音五行长生：土、水生申，火生寅，金生巳，木生亥。",
	),
	quote: [
		"土生申而不生于庚申",
		"水生申而不生于戊申",
		"火生寅而不生于甲寅",
		"金生巳而不生于乙巳",
		"木生亥而不生辛亥",
	],
};

/** 查表依据原文（不挂在查法上）的清单，供逐字核对。 */
export const SHEN_SHA_TABLE_QUOTES: readonly ShenShaTableQuote[] = [NAYIN_SHENG];

export function nayinElementOf(stem: StemName, branch: BranchName): ElementName {
	const element = NAYIN_ELEMENTS[NAYIN_TABLE[`${stem}${branch}`] ?? ""];
	if (element === undefined) throw new Error(`SHEN_SHA_NAYIN: ${stem}${branch} 查不到纳音五行`);
	return element;
}

/**
 * 以年柱纳音五行定位（长生后 offset 位）：别柱地支在此位、且该柱是同五行纳音的干支即命中（如金命见辛巳）。
 * 年柱查不到纳音直接报错；别柱不是六十甲子里的干支，就不是「纳音同五行」的那一柱，不命中。
 */
function nayinPillar(offset: number): ShenShaMethod["hitAt"] {
	return (chart, pos) => {
		if (pos === "Y") return false;
		const element = nayinElementOf(chart.Y.stem, chart.Y.branch);
		const pillar = chart[pos];
		const pillarNayin = NAYIN_TABLE[`${pillar.stem}${pillar.branch}`];
		return (
			pillar.branch === shiftBranch(NAYIN_CHANGSHENG[element], offset) &&
			pillarNayin !== undefined &&
			NAYIN_ELEMENTS[pillarNayin] === element
		);
	};
}

/** 两支互见：`by` 柱是其一，另一支落在哪柱。 */
function pairOf(by: ShenShaPillar, a: BranchName, b: BranchName): Targeted {
	return toTargets((chart) => (chart[by].branch === a ? [b] : chart[by].branch === b ? [a] : []));
}

// ---------------------------------------------------------------- 条目

const BASIS_UNSTATED = "原文只给三合查表，没写以年支还是日支起查。";
/** 作者 2026-12-01 对 #442 八条分歧「全按建议」。 */
const RULING = "author_guidance: AstroZi, 2026-12-01";
const YD_RULED = `三合查表出《三命通会》；起查柱按 ${RULING}（#442 裁定一）：年支、日支都起查，两条都进默认。`;
const YD2_RULED = `原文按「某人」起查，即以年为准；日柱也起查按 ${RULING}（#442 补充裁定「年日都算」），两条都进默认。`;
const YEAR_RULED = `按 ${RULING}（#442 裁定一）只按年起查，日柱不算。`;
/** 作者 2026-12-03 对 #489 七项「按建议」。 */
const RULING_489 = "author_guidance: AstroZi, 2026-12-03（#489 七项按建议）";
const YD_UNSTATED = `原文没写以年干还是日干起查；年、日都起查按 ${RULING}（#442 补充裁定「年日都算」），两条都进默认。`;

const LU = book(
	"第十三章一",
	"禄神是天干临官之地：甲禄寅、乙禄卯、丙戊禄巳、丁己禄午、庚禄申、辛禄酉、壬禄亥、癸禄子；按日干查年、月、日、时支，分岁禄、建禄、坐禄、归禄（导出件行 1116–1118）。",
	"禄位本身在 relations 的 LU_TABLE；按日干逐柱查四支是本目录新增的组合。",
);
const YANG_REN = book(
	"第十三章四",
	"羊刃阳干专属：甲刃在卯、丙戊刃在午、庚刃在酉、壬刃在子；年上、月上、日支、时上羊刃分论（导出件行 1130–1137）。",
	"刃位本身在 relations 的 YANG_REN_TABLE；按日干逐柱查四支是本目录新增的组合。",
);
const BRANCH_CLASS = book(
	"第五章一",
	"四正子午卯酉为四桃花（主桃花、咸池），四驿马寅申巳亥，四墓库辰戌丑未又叫四华盖（导出件行 668–670）。按地支本身分类，不起查。",
	"分类本身在 branch-class.ts；把分类当作桃花、驿马、华盖的一种查法是本目录新增。",
);

const YIN_REN: Pick<ShenShaMethod, "sourceRef" | "sourceFile"> = {
	sourceFile: "open/bazi/src/relations/branch-relations.ts",
	sourceRef: {
		document: "author_guidance: AstroZi, 2026-09-18",
		locator: "open/bazi/src/relations/branch-relations.ts YIN_REN_TABLE",
		note: "阴干是帝旺逆行：乙刃在寅、丁己刃在巳、辛刃在申、癸刃在亥。",
		upstream: {
			kind: "no_upstream",
			reason:
				"阴刃位本身在 relations 的 YIN_REN_TABLE，按作者 2026-09-18 原话新增；AstroZi 旧表没有对应条目。",
		},
	},
};

function classMethod(branchClass: BranchClass, quote: string): ShenShaMethod {
	return {
		id: `branch-class:${branchClass}`,
		by: null,
		on: "branch",
		quote: [quote],
		...BRANCH_CLASS,
		hitAt: (chart, pos) => BRANCH_CLASS_MEMBERS[branchClass].includes(chart[pos].branch),
	};
}

const TIANYI: Readonly<Record<StemName, readonly BranchName[]>> = {
	甲: ["丑", "未"],
	戊: ["丑", "未"],
	庚: ["丑", "未"],
	乙: ["子", "申"],
	己: ["子", "申"],
	丙: ["酉", "亥"],
	丁: ["酉", "亥"],
	壬: ["卯", "巳"],
	癸: ["卯", "巳"],
	辛: ["寅", "午"],
};
const YIMA: Readonly<Record<BranchGroup, BranchName>> = {
	寅午戌: "申",
	申子辰: "寅",
	巳酉丑: "亥",
	亥卯未: "巳",
};
const JIANGXING: Readonly<Record<BranchGroup, BranchName>> = {
	寅午戌: "午",
	申子辰: "子",
	巳酉丑: "酉",
	亥卯未: "卯",
};
const HUAGAI: Readonly<Record<BranchGroup, BranchName>> = {
	寅午戌: "戌",
	申子辰: "辰",
	巳酉丑: "丑",
	亥卯未: "未",
};
const XIANCHI: Readonly<Record<BranchGroup, BranchName>> = {
	寅午戌: "卯",
	巳酉丑: "午",
	申子辰: "酉",
	亥卯未: "子",
};
const JIESHA: Readonly<Record<BranchGroup, BranchName>> = {
	申子辰: "巳",
	寅午戌: "亥",
	巳酉丑: "寅",
	亥卯未: "申",
};
const WANGSHEN: Readonly<Record<BranchGroup, BranchName>> = {
	申子辰: "亥",
	寅午戌: "巳",
	巳酉丑: "申",
	亥卯未: "寅",
};
const ZAISHA: Readonly<Record<BranchGroup, BranchName>> = {
	申子辰: "午",
	寅午戌: "子",
	巳酉丑: "卯",
	亥卯未: "酉",
};
/** 暗金的煞：子午卯酉在巳、寅申巳亥在酉、辰戌丑未在丑（卷三论暗金的煞）。 */
const ANJIN: Readonly<Record<BranchClass, BranchName>> = { 四正: "巳", 四马: "酉", 四库: "丑" };
/** 红鸾：子年起卯逆行（《星学大成》卷一「紅鸞子年加卯逆數」）；天喜在其对冲。 */
export function hongluanOf(yearBranch: BranchName): BranchName {
	return shiftBranch("卯", -BRANCH_ORDER.indexOf(yearBranch));
}

/** 孤辰寡宿按方：亥子丑北、寅卯辰东、巳午未南、申酉戌西。 */
const FANG: Readonly<Record<BranchName, readonly [BranchName, BranchName]>> = {
	亥: ["寅", "戌"],
	子: ["寅", "戌"],
	丑: ["寅", "戌"],
	寅: ["巳", "丑"],
	卯: ["巳", "丑"],
	辰: ["巳", "丑"],
	巳: ["申", "辰"],
	午: ["申", "辰"],
	未: ["申", "辰"],
	申: ["亥", "未"],
	酉: ["亥", "未"],
	戌: ["亥", "未"],
};

const YUEDE: Readonly<Record<BranchGroup, StemName>> = {
	寅午戌: "丙",
	申子辰: "壬",
	亥卯未: "甲",
	巳酉丑: "庚",
};
const YUEDE_HE: Readonly<Record<BranchGroup, StemName>> = {
	寅午戌: "辛",
	申子辰: "丁",
	亥卯未: "己",
	巳酉丑: "乙",
};
/** 天德：卯月坤、子月巽按申、巳落支；未戌丑三月按「辰未戌丑四月，天德亦同属焉」取月德。 */
const TIANDE: Readonly<Record<BranchName, ShenShaTarget>> = {
	寅: "丁",
	卯: "申",
	辰: "壬",
	巳: "辛",
	午: "亥",
	未: "甲",
	申: "癸",
	酉: "寅",
	戌: "丙",
	亥: "乙",
	子: "巳",
	丑: "庚",
};
const DE: Readonly<Record<BranchGroup, readonly StemName[]>> = {
	寅午戌: ["丙", "丁"],
	申子辰: ["壬", "癸", "戊", "己"],
	巳酉丑: ["庚", "辛"],
	亥卯未: ["甲", "乙"],
};
const XIU: Readonly<Record<BranchGroup, readonly StemName[]>> = {
	寅午戌: ["戊", "癸"],
	申子辰: ["丙", "辛", "甲", "己"],
	巳酉丑: ["乙", "庚"],
	亥卯未: ["丁", "壬"],
};
const SEASON_DAY: Readonly<Record<BranchName, string>> = {
	寅: "戊寅",
	卯: "戊寅",
	辰: "戊寅",
	巳: "甲午",
	午: "甲午",
	未: "甲午",
	申: "戊申",
	酉: "戊申",
	戌: "戊申",
	亥: "甲子",
	子: "甲子",
	丑: "甲子",
};

const STEM_NAMES: readonly string[] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
/** 天德当月是天干（丁壬辛…）就落干，是地支（申亥寅巳）就落支。 */
const TIANDE_ON = (chart: ShenShaChart): ShenShaComponent =>
	STEM_NAMES.includes(TIANDE[chart.M.branch]) ? "stem" : "branch";

/** 天德合：《协纪辨方书》卷五逐月八干，四仲月（卯午酉子）天德在四维，无合。六月「巳」按己读。 */
const TIANDE_HE: Readonly<Record<BranchName, readonly StemName[]>> = {
	寅: ["壬"],
	卯: [],
	辰: ["丁"],
	巳: ["丙"],
	午: [],
	未: ["己"],
	申: ["戊"],
	酉: [],
	戌: ["辛"],
	亥: ["庚"],
	子: [],
	丑: ["乙"],
};
/** 太极贵人：四库本卷三论太极贵；戊己取辰戌丑未（作者 2026-12-03，#489）。 */
const TAIJI: Readonly<Record<StemName, readonly BranchName[]>> = {
	甲: ["子", "午"],
	乙: ["子", "午"],
	丙: ["卯", "酉"],
	丁: ["卯", "酉"],
	戊: ["辰", "戌", "丑", "未"],
	己: ["辰", "戌", "丑", "未"],
	庚: ["寅", "亥"],
	辛: ["寅", "亥"],
	壬: ["申", "巳"],
	癸: ["申", "巳"],
};
/** 文昌贵人：四库本卷三「甲人蛇口乙猪頭丙狗丁龍戊向猴己午庚寅辛未貴六壬卯位癸逢牛」。 */
const WENCHANG: Readonly<Record<StemName, BranchName>> = {
	甲: "巳",
	乙: "亥",
	丙: "戌",
	丁: "辰",
	戊: "申",
	己: "午",
	庚: "寅",
	辛: "未",
	壬: "卯",
	癸: "丑",
};
/** 红艳：卷三原文「甲乙逢午丙寅丁未戊子己辰庚戌辛酉壬巳癸申」，四库本与作者本同，照原文。 */
const HONGYAN: Readonly<Record<StemName, BranchName>> = {
	甲: "午",
	乙: "午",
	丙: "寅",
	丁: "未",
	戊: "子",
	己: "辰",
	庚: "戌",
	辛: "酉",
	壬: "巳",
	癸: "申",
};

const SMTH_DE = smth(
	"juan06/056-论印绶.txt",
	"卷六·论印绶（引《渊源论》）",
	"逐月列出天德、月德：子月天德巽、月德壬，亥月天德乙、月德甲，卯月天德坤、月德甲，寅月天德丁、月德丙，午月天德亥（又作乾）、月德丙，巳月天德辛、月德庚，酉月天德寅、月德庚，申月天德癸、月德壬，辰月天德月德俱在壬。",
);

/** 阳男阴女（年支阳、男，或年支阴、女）为顺；缺性别报错。 */
export function isForwardOf(chart: ShenShaChart, name: string): boolean {
	if (chart.gender === undefined)
		throw new Error(`SHEN_SHA_NEEDS_GENDER: ${name}要分阳男阴女、阴男阳女`);
	const yangYear = BRANCH_ORDER.indexOf(chart.Y.branch) % 2 === 0;
	return yangYear === (chart.gender === "male");
}

const YUANCHEN = toTargets((chart) => [
	shiftBranch(chart.Y.branch, isForwardOf(chart, "元辰") ? 7 : 5),
]);

/** 神煞目录。 */
export const SHEN_SHA_CATALOG: readonly ShenShaEntry[] = [
	{
		name: "禄神",
		status: "sourced",
		note: "按日干查四柱地支；《三命通会》卷三论十干禄同表。",
		methods: [
			{
				id: "day-stem",
				by: "D",
				on: "branch",
				quote: ["甲禄寅、乙禄卯、丙戊禄巳、丁己禄午、庚禄申、辛禄酉、壬禄亥、癸禄子"],
				...LU,
				...byStem("D", (stem) => [getLuPosition(stem)]),
			},
		],
	},
	{
		name: "羊刃",
		status: "sourced",
		note: "按日干查四柱地支；阴干不立羊刃（《三命通会》卷三论羊刃也引子平「五阴干无刃」）。",
		methods: [
			{
				id: "day-stem",
				by: "D",
				on: "branch",
				quote: ["甲刃在卯、丙戊刃在午、庚刃在酉、壬刃在子"],
				...YANG_REN,
				...byStem("D", (stem) => {
					const b = getYangRenPosition(stem);
					return b === null ? [] : [b];
				}),
			},
		],
	},
	{
		name: "阴刃",
		status: "sourced",
		note: "按日干查四柱地支，只对阴干。注意：《三命通会》卷三论羊刃以「禄前一辰」立阴干刃（乙辰、丁未、辛戌、癸丑），与作者裁定的帝旺逆行不同；按作者裁定。",
		methods: [
			{
				id: "day-stem",
				by: "D",
				on: "branch",
				quote: ['乙: "寅"'],
				...YIN_REN,
				...byStem("D", (stem) => {
					const b = getYinRenPosition(stem);
					return b === null ? [] : [b];
				}),
			},
		],
	},
	{
		name: "天乙贵人",
		status: "sourced",
		note: `${YD2_RULED}昼夜阴阳贵之分原文自称「臆说」并存，本表不分昼夜。`,
		methods: yearAndDay(
			"stem",
			["所以牛羊为贵", "所以鼠猴为贵", "寄火贵于酉亥，寄水贵于卯巳", "故以马虎为贵"],
			smth(
				"juan03/005-论天乙贵人.txt",
				"卷三·论天乙贵人",
				"甲戊庚贵在丑未，乙己在子申，丙丁在酉亥，壬癸在卯巳，辛在寅午；文中按「甲人」「甲戊庚人」起查。",
			),
			(by) => byStem(by, (stem) => TIANYI[stem]),
		),
	},
	{
		name: "金舆",
		status: "sourced",
		note: YD2_RULED,
		methods: yearAndDay(
			"stem",
			["金舆常居禄前二辰，如甲子人禄在寅，辰为金舆"],
			smth(
				"juan03/002-论金舆.txt",
				"卷三·论金舆",
				"金舆在禄前二辰，例「甲子人禄在寅，辰为金舆」。",
			),
			(by) => byStem(by, (stem) => [shiftBranch(getLuPosition(stem), 2)]),
		),
	},
	{
		name: "驿马",
		status: "sourced",
		defaultMethodIds: ["sanhe:Y", "sanhe:D"],
		note: `${YD_RULED}书第五章一按地支分类（寅申巳亥皆为驿马）的口径保留为可指名查法，不进默认。`,
		methods: [
			...sanheYD(
				"sanhe",
				smth(
					"juan03/003-论驿马.txt",
					"卷三·论驿马",
					"寅午戌马在申，申子辰马在寅，巳酉丑马在亥，亥卯未马在巳。",
				),
				["寅午戌生人，马在申", "申子辰人，马在寅", "巳酉丑人，马在亥", "亥卯未人，马在巳"],
				YIMA,
			),
			classMethod("四马", "四驿马：寅申巳亥"),
		],
	},
	{
		name: "将星",
		status: "sourced",
		note: `${BASIS_UNSTATED}${YD_RULED}`,
		methods: sanheYD(
			"sanhe",
			smth(
				"juan03/017-论灾煞.txt",
				"卷三·论灾煞（并见卷二·论将星华盖「以三合中位谓之将星」）",
				"申子辰将星在子，寅午戌在午，巳酉丑在酉，亥卯未在卯。",
			),
			["申子辰将星在子", "寅午戌在午", "巳酉丑在酉", "亥卯未在卯"],
			JIANGXING,
		),
	},
	{
		name: "华盖",
		status: "sourced",
		defaultMethodIds: ["sanhe:Y", "sanhe:D"],
		note: `${BASIS_UNSTATED}${YD_RULED}书第五章一按地支分类（辰戌丑未皆为华盖）的口径保留为可指名查法，不进默认。`,
		methods: [
			...sanheYD(
				"sanhe",
				smth(
					"juan02/022-论将星华盖.txt",
					"卷二·论将星华盖",
					"以三合底处得库谓之华盖：寅午戌在戌，申子辰在辰，巳酉丑在丑，亥卯未在未。",
				),
				["以三合底处得库谓之华盖"],
				HUAGAI,
			),
			classMethod("四库", "四墓库（四华盖）：辰戌丑未"),
		],
	},
	{
		name: "咸池",
		status: "sourced",
		note: `${BASIS_UNSTATED}${YD_RULED}原文「已酉丑午」的「已」按巳读。`,
		methods: sanheYD(
			"sanhe",
			smth(
				"juan02/023-论咸池.txt",
				"卷二·论咸池",
				"沐浴之地名咸池，一名桃花煞：寅午戌卯、巳酉丑午、申子辰酉、亥卯未子。",
			),
			["寅午戌卯", "丑午、申子辰酉、亥卯未子"],
			XIANCHI,
		),
	},
	{
		name: "桃花",
		status: "sourced",
		defaultMethodIds: ["sanhe:Y", "sanhe:D"],
		note: `${BASIS_UNSTATED}${YD_RULED}《三命通会》卷三总论的桃花煞与卷二咸池同表；书第五章一按地支分类（子午卯酉皆为桃花）的口径保留为可指名查法，不进默认。`,
		methods: [
			...sanheYD(
				"sanhe",
				smth(
					"juan03/023-总论诸神煞.txt",
					"卷三·总论诸神煞（桃花红艳煞）",
					"亥卯未在子，巳酉丑在午，寅午戌在卯，申子辰在酉，为桃花煞。",
				),
				["亥卯未在子，巳酉丑在午，寅午戌在卯，申子辰在酉，为桃花煞"],
				XIANCHI,
			),
			classMethod("四正", "子午卯酉——力量最纯"),
		],
	},
	{
		name: "劫煞",
		status: "sourced",
		note: `${BASIS_UNSTATED}${YD_RULED}`,
		methods: sanheYD(
			"sanhe",
			smth(
				"juan03/012-论劫煞亡神.txt",
				"卷三·论劫煞亡神",
				"劫在五行绝处：申子辰以巳，寅午戌以亥，巳酉丑以寅，亥卯未以申为劫煞。",
			),
			["申子辰以巳为劫煞", "寅午戌以亥为劫煞", "巳酉丑以寅为劫煞", "亥卯未以申为劫煞"],
			JIESHA,
		),
	},
	{
		name: "亡神",
		status: "sourced",
		note: `${BASIS_UNSTATED}${YD_RULED}`,
		methods: sanheYD(
			"sanhe",
			smth(
				"juan03/012-论劫煞亡神.txt",
				"卷三·论劫煞亡神",
				"亡在五行临官：申子辰以亥，寅午戌以巳，巳酉丑以申，亥卯未以寅为亡神。",
			),
			["申子辰以亥为亡神", "寅午戌以巳为亡神", "巳酉丑以申为亡神", "亥卯未以寅为亡神"],
			WANGSHEN,
		),
	},
	{
		name: "灾煞",
		status: "sourced",
		note: `${BASIS_UNSTATED}${YEAR_RULED}`,
		methods: [
			{
				id: "sanhe:Y",
				by: "Y",
				on: "branch",
				quote: [
					"申子辰将星在子，午却去冲子",
					"寅午戌在午，子却去冲",
					"巳酉丑在酉，卯却去冲",
					"亥卯未在卯，酉却去冲",
				],
				...smth(
					"juan03/017-论灾煞.txt",
					"卷三·论灾煞",
					"冲破将星谓之灾煞：申子辰在午，寅午戌在子，巳酉丑在卯，亥卯未在酉；只以年支起查按 author_guidance: AstroZi, 2026-12-01（#442 裁定一）。",
				),
				...bySanhe("Y", ZAISHA),
			},
		],
	},
	{
		name: "孤辰",
		status: "sourced",
		note: `${YEAR_RULED}原文明列亥子丑、寅卯辰两方，余两方「皆依此推」。`,
		methods: [
			{
				id: "year-branch",
				by: "Y",
				on: "branch",
				quote: ["如亥子丑逐方三位，进前一辰见寅为孤", "如寅卯辰人，巳为孤", "其余三方皆依此推"],
				...smth(
					"juan03/020-论孤辰寡宿.txt",
					"卷三·论孤辰寡宿",
					"按年支所在方，进前一辰为孤辰：亥子丑寅，寅卯辰巳，巳午未申，申酉戌亥。",
				),
				...toTargets((chart) => [FANG[chart.Y.branch][0]]),
			},
		],
	},
	{
		name: "寡宿",
		status: "sourced",
		note: `${YEAR_RULED}原文明列亥子丑、寅卯辰两方，余两方「皆依此推」。`,
		methods: [
			{
				id: "year-branch",
				by: "Y",
				on: "branch",
				quote: ["退后一辰见戌为寡", "丑为寡", "其余三方皆依此推"],
				...smth(
					"juan03/020-论孤辰寡宿.txt",
					"卷三·论孤辰寡宿",
					"按年支所在方，退后一辰为寡宿：亥子丑戌，寅卯辰丑，巳午未辰，申酉戌未。",
				),
				...toTargets((chart) => [FANG[chart.Y.branch][1]]),
			},
		],
	},
	{
		name: "元辰",
		status: "sourced",
		note: `${YEAR_RULED}需性别：阳男阴女在冲前一位，阴男阳女在冲后一位。`,
		methods: [
			{
				id: "year-branch",
				by: "Y",
				on: "branch",
				quote: [
					"是以阳男阴女，在冲前一位支辰；阴男阳女，在冲后一位支辰",
					"假如甲子生男，与甲午对冲，即乙未为正",
				],
				...smth(
					"juan03/015-论元辰.txt",
					"卷三·论元辰",
					"阳男阴女取年支冲支前一位，阴男阳女取冲支后一位。",
				),
				...YUANCHEN,
			},
		],
	},
	{
		name: "天罗",
		status: "sourced",
		note: `${YD2_RULED}原文另有「火命人有天罗」的纳音口径，未建。`,
		methods: yearAndDay(
			"branch",
			["戌亥为天罗", "戌人得亥，亥人得戌，皆曰猪犬侵凌"],
			smth("juan03/021-论天罗地网.txt", "卷三·论天罗地网", "戌人得亥、亥人得戌为天罗。"),
			(by) => pairOf(by, "戌", "亥"),
		),
	},
	{
		name: "地网",
		status: "sourced",
		note: `${YD2_RULED}原文另有「水、土命人有地网」的纳音口径，未建。`,
		methods: yearAndDay(
			"branch",
			["辰巳为地网", "辰人得巳，巳人得辰，皆曰龙蛇混杂"],
			smth("juan03/021-论天罗地网.txt", "卷三·论天罗地网", "辰人得巳、巳人得辰为地网。"),
			(by) => pairOf(by, "辰", "巳"),
		),
	},
	{
		name: "月德贵人",
		status: "sourced",
		note: "以月支三合局查天干：寅午戌月丙，申子辰月壬，亥卯未月甲，巳酉丑月庚。卷三原文「故壬甲丙癸谓之月德」的「癸」与同段「壬入垣于庚」和卷六逐月表不合，按庚。",
		methods: [
			{
				id: "month",
				by: "M",
				on: "stem",
				quote: [
					"子天德在巽，月德在壬，亥天德在乙，月德在甲",
					"天德在坤，月德在甲，寅月偏印，天德在丁，月德在丙",
					"天德在亥，月德在丙，巳月偏印，天德在辛，月德在庚",
					"天德在寅，月德在庚，申月偏印，天德在癸，月德在壬",
					"天德月德俱在壬，印绶在辰",
				],
				...SMTH_DE,
				...byMonth((m) => [YUEDE[groupOf(m)]]),
			},
		],
	},
	{
		name: "月德合",
		status: "sourced",
		note: "月德干的五合：寅午戌月辛，申子辰月丁，亥卯未月己，巳酉丑月乙。",
		methods: [
			{
				id: "month",
				by: "M",
				on: "stem",
				quote: ["正月丙与辛合，二月甲与己合，三月壬与丁合，四月庚与乙合"],
				...smth(
					"juan03/007-论天月德.txt",
					"卷三·论天月德（月德合）",
					"月德合如正月丙与辛合、二月甲与己合、三月壬与丁合、四月庚与乙合，余照此。",
				),
				...byMonth((m) => [YUEDE_HE[groupOf(m)]]),
			},
		],
	},
	{
		name: "天德贵人",
		status: "sourced",
		note: `逐月表由卷三、卷六拼成。卯月「坤」、子月「巽」按卷三「寅申巳亥中有乾坤艮巽」取四孟派，落申、巳（${RULING}，#442 裁定二）；未、戌、丑三月按卷三「辰未戌丑四月，天德亦同属焉」取当月月德（甲、丙、庚），辰月有卷六例证。`,
		methods: [
			{
				id: "month",
				by: "M",
				on: TIANDE_ON,
				quote: [
					"子天德在巽",
					"亥天德在乙",
					"卯月正印，天德在坤",
					"寅月偏印，天德在丁",
					"午月正印，天德在亥",
					"庚日生午月正印，天德在乾",
					"巳月偏印，天德在辛",
					"酉月正印，天德在寅",
					"申月偏印，天德在癸",
				],
				...SMTH_DE,
				...byMonth((m) => [TIANDE[m]]),
			},
		],
	},
	{
		name: "天德合",
		status: "sourced",
		note: `照《协纪辨方书》卷五逐月表：寅月壬、辰月丁、巳月丙、未月己、申月戊、戌月辛、亥月庚、丑月乙；卯、午、酉、子四仲月原文「無合」。表中「六月巳」按己读（天德甲合己）。《三命通会》卷三论天月德「二月坤与巽合」的卦位合不建（${RULING_489}）。`,
		methods: [
			{
				id: "month",
				by: "M",
				on: "stem",
				quote: ["正月壬三月丁四月丙六月巳七月戊九月辛十月庚十二月乙是也四仲之月天徳居四維故無合也"],
				...wiki(
					"协纪卷五",
					"卷五·天德合（引《历例》）",
					"天德合逐月：正月壬、三月丁、四月丙、六月己（原文作巳）、七月戊、九月辛、十月庚、十二月乙；四仲之月天德居四维，无合。",
				),
				...byMonth((m) => TIANDE_HE[m]),
			},
		],
	},
	{
		name: "德秀（德）",
		status: "sourced",
		note: "以月支三合局查天干。",
		methods: [
			{
				id: "month",
				by: "M",
				on: "stem",
				quote: [
					"故寅午戌月，丙丁为德，戊癸为秀。申子辰月，壬癸戊己为德，丙辛甲己为秀。巳酉丑月，庚辛为德，乙庚为秀。亥卯未月，甲乙为德，丁壬为秀",
				],
				...smth(
					"juan03/011-论德秀.txt",
					"卷三·论德秀",
					"寅午戌月丙丁为德，申子辰月壬癸戊己，巳酉丑月庚辛，亥卯未月甲乙。",
				),
				...byMonth((m) => DE[groupOf(m)]),
			},
		],
	},
	{
		name: "德秀（秀）",
		status: "sourced",
		note: "以月支三合局查天干。",
		methods: [
			{
				id: "month",
				by: "M",
				on: "stem",
				quote: ["戊癸为秀", "丙辛甲己为秀", "乙庚为秀", "丁壬为秀"],
				...smth(
					"juan03/011-论德秀.txt",
					"卷三·论德秀",
					"寅午戌月戊癸为秀，申子辰月丙辛甲己，巳酉丑月乙庚，亥卯未月丁壬。",
				),
				...byMonth((m) => XIU[groupOf(m)]),
			},
		],
	},
	{
		name: "天赦",
		status: "sourced",
		note: "按月支定季（寅卯辰春、巳午未夏、申酉戌秋、亥子丑冬，书第五章一），看日柱。",
		methods: [
			{
				id: "season-day",
				by: "M",
				on: "pillar",
				quote: ["有天赦日，春戊寅，夏甲午，秋戊申，冬甲子"],
				...smth(
					"juan03/007-论天月德.txt",
					"卷三·论天月德（天赦日）",
					"天赦日：春戊寅，夏甲午，秋戊申，冬甲子。",
				),
				hitAt: (chart, pos) =>
					pos === "D" && SEASON_DAY[chart.M.branch] === `${chart.D.stem}${chart.D.branch}`,
			},
		],
	},
	{
		name: "十恶大败",
		status: "sourced",
		note: "只看日柱（原文「当以日上见之为是，其余不论」）。《元白经》按年配日的另一口径未建。日表取己丑：卷三原文字面作乙丑（第 6 行），同节规则「十日禄入空亡」与《元白经》例都指向己丑，乙丑为讹字，按 author_guidance: AstroZi, 2026-12-03（#489 裁定）改为己丑。",
		methods: [
			{
				id: "day",
				by: null,
				on: "pillar",
				quote: [
					"如甲辰、乙巳",
					"壬申者",
					"余如丙申、丁亥、庚辰、戊戌、癸亥、辛巳、乙丑等日皆仿此",
					"当以日上见之为是",
				],
				...smth(
					"juan03/022-论十恶大败.txt",
					"卷三·论十恶大败",
					"十日：甲辰、乙巳、壬申、丙申、丁亥、庚辰、戊戌、癸亥、辛巳、己丑（原文字面作乙丑，按 #489 裁定改）；以日上见之为是。",
				),
				hitAt: dayPillarIn([
					"甲辰",
					"乙巳",
					"壬申",
					"丙申",
					"丁亥",
					"庚辰",
					"戊戌",
					"癸亥",
					"辛巳",
					"己丑",
				]),
			},
		],
	},
	{
		name: "魁罡",
		status: "sourced",
		note: `只立《三命通会》卷六四日：庚辰、壬辰、戊戌、庚戌；戊辰不算，归日德（${RULING}，#442 裁定三）。《八字命稿精要》称戊辰为「魁罡日之一」（导出件行 535）、卷七论娼「戊辰魁罡」均不采。`,
		methods: [
			{
				id: "day:juan06",
				by: null,
				on: "pillar",
				quote: ["此格有四日：庚辰、壬辰、戊戌、庚戌"],
				...smth("juan06/020-魁罡.txt", "卷六·魁罡", "此格有四日：庚辰、壬辰、戊戌、庚戌，须日位。"),
				hitAt: dayPillarIn(["庚辰", "壬辰", "戊戌", "庚戌"]),
			},
		],
	},
	{
		name: "太极贵人",
		status: "sourced",
		note: `照四库本卷三论太极贵：甲乙子午、丙丁卯酉、庚辛寅亥、壬癸申巳（作者本壬癸句缺「申」，四库本作「先得申而生」）。戊己「喜生乎申，得辰戌丑未為正庫」取辰戌丑未，「生乎申」不取（${RULING_489}）。${YD_UNSTATED}`,
		methods: yearAndDay(
			"stem",
			[
				"甲乙木先造乎子坎水助而生後終乎午離火焚而死",
				"丙丁火先喜出乎震卯也後喜藏乎兌酉也",
				"庚辛金得寅乃金生乎艮見亥乃金廟乎乾",
				"壬癸水先得申而生後得巳而納",
				"戊己土也喜生乎申得辰戌丑未為正庫",
			],
			wiki(
				"三命通会卷三",
				"卷三·论太极贵",
				"甲乙子午、丙丁卯酉、庚辛寅亥、壬癸申巳、戊己辰戌丑未。",
			),
			(by) => byStem(by, (stem) => TAIJI[stem]),
		),
	},
	{
		name: "文昌贵人",
		status: "sourced",
		note: `照四库本卷三「文昌貴」诀：甲巳、乙亥、丙戌、丁辰、戊申、己午、庚寅、辛未、壬卯、癸丑。作者本首句作「甲乙蛇口」重出乙，四库本作「甲人蛇口」；作者 2026-12-01 倾向的辛落子不采，改照四库本（${RULING_489}）。同节「文星贵」诀不建。${YD2_RULED}`,
		methods: yearAndDay(
			"stem",
			["有文昌貴甲人蛇口乙猪頭丙狗丁龍戊向猴己午庚寅辛未貴六壬卯位癸逢牛"],
			wiki(
				"三命通会卷三",
				"卷三·论太极贵（附文昌贵）",
				"甲人蛇口（巳）、乙猪头（亥）、丙狗（戌）、丁龙（辰）、戊向猴（申）、己午、庚寅、辛未、壬卯、癸逢牛（丑）。",
			),
			(by) => byStem(by, (stem) => [WENCHANG[stem]]),
		),
	},
	{
		name: "学堂",
		status: "sourced",
		note: `取卷三论学堂词馆「正位」：以年柱纳音五行（命）的长生位为学堂，别柱见该支、且该柱纳音同五行即是（金命见辛巳、木命己亥、水命甲申、土命戊申、火命丙寅；土随水）。学堂会禄、学堂会食、官星学堂等别说不建（${RULING_489}）。年柱自身不算，原文作「见」。`,
		methods: [
			{
				id: "nayin-changsheng",
				by: "Y",
				on: "pillar",
				quote: ["長生乃學堂之正位如金命見辛巳金長生在巳辛巳納音又屬金是也"],
				...wiki(
					"三命通会卷三",
					"卷三·论学堂词馆",
					"长生乃学堂正位：金命见辛巳，金长生在巳，辛巳纳音又属金。纳音长生位见 `NAYIN_SHENG`（卷一）。",
				),
				hitAt: nayinPillar(0),
			},
		],
	},
	{
		name: "词馆",
		status: "sourced",
		note: `取卷三论学堂词馆「正位」：以年柱纳音五行（命）的临官位为词馆，别柱见该支、且该柱纳音同五行即是（金命见壬申、木命庚寅、水命癸亥、土命丁亥、火命乙巳；土随水）。官贵临官等别说不建（${RULING_489}）。年柱自身不算，原文作「见」。`,
		methods: [
			{
				id: "nayin-linguan",
				by: "Y",
				on: "pillar",
				quote: ["臨官乃詞館正位如金命見壬申金臨官在申壬申納音又屬金是也"],
				...wiki(
					"三命通会卷三",
					"卷三·论学堂词馆",
					"临官乃词馆正位：金命见壬申，金临官在申，壬申纳音又属金。临官在纳音长生后三位。",
				),
				hitAt: nayinPillar(3),
			},
		],
	},
	{
		name: "三奇",
		status: "sourced",
		note: `收两组：乙丙丁为天上三奇、甲戊庚为地下三奇，辛壬癸不收（${RULING}，#442 裁定六，照卷三论三奇）。三干都在四柱天干上就算，命中各干所在柱；原文「顺布为吉」、乙丙丁「似又不论顺逆」、甲戊庚「顺者为贵，逆者福慢，乱者不寿」，顺逆是断语，不在本表。`,
		methods: [
			{
				id: "tianshang",
				by: null,
				on: "stem",
				quote: ["乙丙丁出于贵人干德配支之妙", "三干相连而无间", "论三奇，太岁不带而月日时带着"],
				...smth(
					"juan03/006-论三奇.txt",
					"卷三·论三奇（天上三奇）",
					"乙丙丁随贵人在天，为天上三奇；四柱天干见齐乙丙丁即是，太岁不带而月日时带着也算。",
				),
				hitAt: sanQi(["乙", "丙", "丁"]),
			},
			{
				id: "dixia",
				by: null,
				on: "stem",
				quote: [
					"以甲为阳木之魁，戊为阳土之君，庚为阳金之精，地有此三物为奇",
					"天干年月日时顺布为吉",
				],
				...smth(
					"juan03/006-论三奇.txt",
					"卷三·论三奇（甲戊庚）",
					"甲戊庚地有此三物为奇；归作地下三奇按作者 2026-12-01 裁定。辛壬癸原文称「其说无据」，不收。",
				),
				hitAt: sanQi(["甲", "戊", "庚"]),
			},
		],
	},
	{
		name: "红艳",
		status: "sourced",
		note: `照原文：甲午、乙午、丙寅、丁未、戊子、己辰、庚戌、辛酉、壬巳、癸申。四库本与作者本同作「戊子」「壬巳」，后出诸书作戊辰、壬子等，不改字（${RULING_489}）。「女命最忌之」是断语，不限女命。${YD_UNSTATED}`,
		methods: yearAndDay(
			"stem",
			["甲乙逢午丙寅丁未戊子己辰庚戌辛酉壬巳癸申為紅艶煞女命最忌之"],
			wiki(
				"三命通会卷三",
				"卷三·桃花红艳煞",
				"甲乙逢午、丙寅、丁未、戊子、己辰、庚戌、辛酉、壬巳、癸申为红艳煞。",
			),
			(by) => byStem(by, (stem) => [HONGYAN[stem]]),
		),
	},
	{
		name: "红鸾",
		status: "sourced",
		note: `按年支：子年起卯逆行（子卯、丑寅、寅丑、卯子、辰亥、巳戌、午酉、未申、申未、酉午、戌巳、亥辰）。出四库本《星学大成》卷一「論紅鸞天喜」；原书是七政四余星命书，按「限」论（「若限坐其上」），四柱按年支起查依 ${RULING}（#442 裁定八：天喜、红鸾用年支一派）。旁证：简体录入本《张果星宗》「地支吉凶星例四、以年支横取」逐支表、《神峰通考》「卯起红鸾逆数通」（同摘录，非四库本，不作出处）。《三命通会》卷六「红鸾天印」是食神格，不是此星。`,
		methods: [
			{
				id: "year-branch",
				by: "Y",
				on: "branch",
				quote: ["紅鸞子年加卯逆數"],
				...wiki("星学大成卷一", "卷一·論紅鸞天喜", "子年加卯逆数：年支每进一位，红鸾退一位。"),
				...toTargets((chart) => [hongluanOf(chart.Y.branch)]),
			},
		],
	},
	{
		name: "天喜",
		status: "sourced",
		note: `按年支，在红鸾对冲（子年在酉逆行）。出四库本《星学大成》卷一「天喜子年加酉逆數……二者每毎相對」，卷三駕後神煞歌「子年紅鸞卯為首天喜對宫在於酉」同。按年支一派是 ${RULING}（#442 裁定八），不用卷三论天月德按季的「天喜神，春戊，夏丑，秋辰、冬未」（作者本「春戊」，四库本作「春戌」）。原书按「限」论，四柱按年支起查依同一裁定。`,
		methods: [
			{
				id: "year-branch",
				by: "Y",
				on: "branch",
				quote: ["天喜子年加酉逆數", "二者每毎相對子紅鸞則午是天喜卯紅鸞則酉是天喜也"],
				...wiki(
					"星学大成卷一",
					"卷一·論紅鸞天喜",
					"子年加酉逆数，与红鸾相对（红鸾子则天喜午，红鸾卯则天喜酉）。",
				),
				...toTargets((chart) => [shiftBranch(hongluanOf(chart.Y.branch), 6)]),
			},
		],
	},
	{
		name: "国印贵人",
		status: "sourced",
		note: `禄前九位（禄位起数含本位）：甲戌、乙亥、丙丑、丁寅、戊丑、己寅、庚辰、辛巳、壬未、癸申。出四库本《星学大成》卷一「唐符祿前八位是國印祿前九位是」；简体录入本《张果星宗》逐干表与「以年干横取」表同（旁证，非四库本）。${YD_UNSTATED}《三命通会》卷三论正印是纳音正库，不是国印贵人。`,
		methods: yearAndDay(
			"stem",
			["國印祿前九位是"],
			wiki(
				"星学大成卷一",
				"卷一·論赦文節下（唐符、國印）",
				"国印在禄前九位：禄位为第一位，顺数到第九位。",
			),
			(by) => byStem(by, (stem) => [shiftBranch(getLuPosition(stem), 8)]),
		),
	},
	{
		name: "暗金的煞",
		status: "sourced",
		note: `一煞三名（吟呻、破碎、白衣）：子午卯酉在巳、寅申巳亥在酉、辰戌丑未在丑。原文没写以年支还是日支起查（四库本题注「今選擇家以月取」是择日家用法，不作四柱依据）；年、日都起查按 ${RULING}（#442 补充裁定「年日都算」），两条都进默认。四库本作「子午卯酉在己」，「己」不是地支，按作者本「巳」读。`,
		methods: yearAndDay(
			"branch",
			["此一煞而有三名", "子午卯酉在巳，寅申巳亥在酉，辰戌丑未在丑"],
			smth(
				"juan03/016-论暗金的煞.txt",
				"卷三·论暗金的煞",
				"按起查支所属四正、四马、四库查：四正在巳，四马在酉，四库在丑。",
			),
			(by) => toTargets((chart) => [ANJIN[branchClassOf(chart[by].branch)]]),
		),
	},
];

const BY_NAME: ReadonlyMap<string, ShenShaEntry> = new Map(
	SHEN_SHA_CATALOG.map((entry) => [entry.name, entry]),
);

/** 不在原局目录、归岁运神煞的名字（作者 2026-12-01，#442 裁定七）。 */
export const SHEN_SHA_LUCK_ONLY: readonly string[] = ["白虎"];

/** 不作独立神煞、从目录删掉的名字与理由（作者 2026-12-03，#489）。 */
export const SHEN_SHA_DROPPED: Readonly<Record<string, string>> = {
	绝夫罡: `钉住的原文与外部考证都找不到查法；不作独立神煞，从目录删掉（${RULING_489}）。`,
	绝妻罡: `钉住的原文与外部考证都找不到查法；不作独立神煞，从目录删掉（${RULING_489}）。`,
	沐浴: `沐浴是长生十二宫的一位，已由长生查询覆盖；卷二论咸池「五行沐浴之地，名咸池」即咸池。不作独立神煞，从目录删掉（${RULING_489}）。`,
};

export function getShenShaEntry(name: string): ShenShaEntry {
	const entry = BY_NAME.get(name);
	if (entry !== undefined) return entry;
	if (SHEN_SHA_LUCK_ONLY.includes(name))
		throw new Error(`SHEN_SHA_LUCK_ONLY: 「${name}」归岁运神煞（#453），不在原局目录`);
	if (name in SHEN_SHA_DROPPED)
		throw new Error(`SHEN_SHA_DROPPED: 「${name}」${SHEN_SHA_DROPPED[name]}`);
	throw new Error(`SHEN_SHA_UNKNOWN: 目录里没有「${name}」`);
}

/** `sourced` 条目进默认查询的查法。 */
export function defaultMethodsOf(entry: ShenShaEntry): readonly ShenShaMethod[] {
	if (entry.defaultMethodIds === undefined) return entry.methods;
	return entry.methods.filter((method) => entry.defaultMethodIds!.includes(method.id));
}

function hitsOf(name: string, method: ShenShaMethod, chart: ShenShaChart): ShenShaHit[] {
	return SHEN_SHA_PILLARS.filter((pos) => method.hitAt(chart, pos)).map((pos) => ({
		name,
		pos,
		by: method.by,
		on: typeof method.on === "function" ? method.on(chart, pos) : method.on,
		method: method.id,
		sourceRef: method.sourceRef,
	}));
}

/** 要性别才能查的条目（阳男阴女、阴男阳女）。 */
export const SHEN_SHA_NEEDS_GENDER: readonly string[] = ["元辰"];

export interface ShenShaQueryOptions {
	/** 盘上没有性别时，须显式声明跳过要性别的条目（元辰）；否则报错，不默默少查。 */
	readonly skipGenderDependent?: boolean;
}

/** 默认查询：只含 `sourced` 神煞的默认查法。缺性别且未声明跳过时报 `SHEN_SHA_NEEDS_GENDER`。 */
export function getShenShaHits(
	chart: ShenShaChart,
	options: ShenShaQueryOptions = {},
): ShenShaHit[] {
	const skip = chart.gender === undefined && options.skipGenderDependent === true;
	return SHEN_SHA_CATALOG.filter(
		(entry) => entry.status === "sourced" && !(skip && SHEN_SHA_NEEDS_GENDER.includes(entry.name)),
	).flatMap((entry) =>
		defaultMethodsOf(entry).flatMap((method) => hitsOf(entry.name, method, chart)),
	);
}

/** 指名查法查一条神煞。`unresolved` 没有查法，直接报错；`contested` 须给出查法 id。 */
export function getShenShaHitsByMethod(
	name: string,
	methodId: string,
	chart: ShenShaChart,
): ShenShaHit[] {
	const entry = getShenShaEntry(name);
	const method = entry.methods.find((candidate) => candidate.id === methodId);
	if (method === undefined)
		throw new Error(`SHEN_SHA_NO_METHOD: 「${name}」状态 ${entry.status}，没有查法 ${methodId}`);
	return hitsOf(name, method, chart);
}

/** 某柱是否带某个 `sourced` 神煞（任一默认查法命中）。`contested`、`unresolved` 报错，不默默返回 false。 */
export function hasShenSha(name: string, pos: ShenShaPillar, chart: ShenShaChart): boolean {
	const entry = getShenShaEntry(name);
	if (entry.status !== "sourced")
		throw new Error(`SHEN_SHA_NOT_DEFAULT: 「${name}」状态 ${entry.status}，不进默认查询`);
	return defaultMethodsOf(entry).some((method) => method.hitAt(chart, pos));
}
