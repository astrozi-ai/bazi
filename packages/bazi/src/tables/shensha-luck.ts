/**
 * 岁运神煞（#453）：「哪一步大运、哪一年流年带哪个神煞」的确定性查询，逐条带出处。
 *
 * 两类条目，每条查法带两处出处：
 *   - 原文明说岁运也论的（天乙、驿马、元辰、孤辰寡宿、天罗地网，与岁运独有的丧门、吊客、病符、死符、
 *     官符、勾、绞）：`sourceRef`／`quote` 是原文说此煞岁运也论的那句（如卷三论元辰「若岁运临之」），
 *     只在原文说的岁运柱上论。丧门这一组与勾绞，《三命通会》只说流年；作者 2026-12-03 裁定按《渊海子平》
 *     论大运也论大运（#453 校对裁定二），另出一条 `:dayun` 查法，出处注这条裁定。
 *   - 白虎：四说并列（`contested`，#453 校对裁定四；纳音旺位对宫一说 2026-12-04 补钉原文），要指名查法。
 *   - 宅墓煞：查表出四库本《三命通会》卷三，岁运出卷二论太岁与《渊海子平》论太岁、论大运，只在岁运目录。
 *   - 其余原局 `sourced` 神煞：原文没说岁运也论，按作者裁定一律套到大运、流年
 *     （author_guidance: AstroZi, 2026-12-03，#453 裁定一）。`sourceRef` 是这条裁定，`quote` 是原局查表的原文。
 * `tableRef` 是查表本身的出处。与原局目录同名的条目直接复用原局查法（`./shensha.ts` 的 `targets`），
 * 不另抄表；岁运独有的条目查表与岁运出处同在一段原文。起查柱不变，目标换成大运、流年的干支。
 * 原局只看日柱整柱、要三干齐见、要整柱干支相见的神煞（`LUCK_NOT_APPLICABLE`）岁运目录收不下，不套。
 *
 * 三种状态与原局目录一致：`sourced` 进默认查询；`contested` 并列查法、要指名；`unresolved` 无查法。
 * 「行年」按流年读：卷三论驿马同段「小运及行年合驿马」，例作「小运及太岁至亥」。小运不在本表。
 * 只出「哪柱带哪个神煞」，不出吉凶断语。
 */
import type { BranchName, TableSourceRef } from "@iching/core";
import {
	defaultMethodsOf,
	getShenShaEntry,
	isForwardOf,
	NAYIN_CHANGSHENG,
	NAYIN_SHENG,
	nayinElementOf,
	SHEN_SHA_CATALOG,
	type ShenShaChart,
	type ShenShaEntry,
	type ShenShaGanZhi,
	type ShenShaMethod,
	type ShenShaPillar,
	type ShenShaStatus,
	type ShenShaTarget,
	type ShenShaTableQuote,
	WIKI_DOCUMENTS,
	WIKI_EXCERPT_OF,
	type WikiDocument,
} from "./shensha.ts";

/** 岁运柱：大运（DY）、流年（LN）。 */
export type LuckColumn = "DY" | "LN";
export const LUCK_COLUMNS: readonly LuckColumn[] = ["DY", "LN"];

export interface LuckShenShaMethod {
	readonly id: string;
	/** 以原局哪一柱起查。 */
	readonly by: ShenShaPillar;
	/** 原文说在哪些岁运柱上论。 */
	readonly applies: readonly LuckColumn[];
	/** 岁运也论的出处。 */
	readonly sourceRef: TableSourceRef;
	/** 岁运出处的原文摘句，逐字；测试核对它出现在 `sourceFile` 里（忽略换行）。 */
	readonly quote: readonly string[];
	readonly sourceFile: string;
	/** 查表本身的出处：复用原局查法的，是原局那条查法的 `sourceRef`。 */
	readonly tableRef: TableSourceRef;
	/** 从原局起查柱推出的目标干支；岁运柱天干或地支在其中即命中。 */
	readonly targets: (chart: ShenShaChart) => readonly ShenShaTarget[];
}

export interface LuckShenShaEntry {
	readonly name: string;
	readonly status: ShenShaStatus;
	readonly methods: readonly LuckShenShaMethod[];
	/** `sourced` 条目进默认查询的查法 id；缺省为全部查法。 */
	readonly defaultMethodIds?: readonly string[];
	readonly note: string;
}

export interface LuckShenShaHit {
	readonly name: string;
	readonly luck: LuckColumn;
	readonly by: ShenShaPillar;
	/** 落在岁运柱的天干还是地支。 */
	readonly on: "stem" | "branch";
	readonly method: string;
	readonly sourceRef: TableSourceRef;
	readonly tableRef: TableSourceRef;
}

/** 要查的一根岁运柱。 */
export interface LuckPillarInput {
	readonly column: LuckColumn;
	readonly ganZhi: ShenShaGanZhi;
}

// ---------------------------------------------------------------- 出处

const SMTH_DOCUMENT = "《三命通会》（作者 2026-12-01 附件全文，按卷章拆分）";
const SMTH_DIR = "docs/sources/sanming-tonghui";
const NO_UPSTREAM =
	"AstroZi 与公开 bazi 旧神煞表的岁运口径都没有出处（#453 补充），只当线索；本条按《三命通会》原文建。";

export type LuckRef = Pick<LuckShenShaMethod, "sourceRef" | "sourceFile" | "quote">;

const WIKI_UPSTREAM =
	"AstroZi 与公开 bazi 旧神煞表的岁运口径都没有出处（#453 补充），只当线索；本条按钉住的维基文库原文建。";

/** 维基文库固定修订摘录（`WIKI_EXCERPT_OF`，#453 校对裁定）。 */
function wiki(
	document: WikiDocument,
	locator: string,
	note: string,
	quote: readonly string[],
): LuckRef {
	return {
		sourceFile: WIKI_EXCERPT_OF[document],
		quote,
		sourceRef: {
			document: WIKI_DOCUMENTS[document],
			locator,
			note,
			upstream: { kind: "no_upstream", reason: WIKI_UPSTREAM },
		},
	};
}

function smth(file: string, locator: string, note: string, quote: readonly string[]): LuckRef {
	return {
		sourceFile: `${SMTH_DIR}/${file}`,
		quote,
		sourceRef: {
			document: SMTH_DOCUMENT,
			locator,
			note,
			upstream: { kind: "no_upstream", reason: NO_UPSTREAM },
		},
	};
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

// ---------------------------------------------------------------- 查法构件

/** 复用原局目录同名条目的查法：起查柱、目标地支、查表出处都取原局那条。 */
function fromNatal(
	name: string,
	methodIds: readonly string[],
	applies: readonly LuckColumn[],
	ref: LuckRef,
): LuckShenShaMethod[] {
	const entry = getShenShaEntry(name);
	return methodIds.map((id) =>
		luckOf(
			name,
			entry.methods.find((candidate) => candidate.id === id),
			applies,
			ref,
		),
	);
}

function luckOf(
	name: string,
	method: ShenShaMethod | undefined,
	applies: readonly LuckColumn[],
	ref: LuckRef,
): LuckShenShaMethod {
	if (method?.targets === undefined || method.by === null)
		throw new Error(
			`SHEN_SHA_LUCK_NO_TARGETS: 「${name}」${method?.id ?? "?"} 不是按起查柱推目标干支的查法`,
		);
	return {
		id: method.id,
		by: method.by,
		applies,
		...ref,
		tableRef: method.sourceRef,
		targets: method.targets,
	};
}

/** 岁运独有的查法：以年支起查，查表出处就是岁运出处。 */
function byYear(
	id: string,
	applies: readonly LuckColumn[],
	ref: LuckRef,
	targets: (chart: ShenShaChart) => readonly BranchName[],
): LuckShenShaMethod {
	return { id, by: "Y", applies, ...ref, tableRef: ref.sourceRef, targets };
}

/** 年支前后数 offset 位（前为正）。 */
const yearShift =
	(offset: number) =>
	(chart: ShenShaChart): readonly BranchName[] => [shiftBranch(chart.Y.branch, offset)];

// ---------------------------------------------------------------- 条目

const BOTH: readonly LuckColumn[] = ["DY", "LN"];
const LN: readonly LuckColumn[] = ["LN"];
const DY: readonly LuckColumn[] = ["DY"];

const RULING_ONE = "author_guidance: AstroZi, 2026-12-03";

function guidanceRef(locator: string, note: string): TableSourceRef {
	return {
		document: RULING_ONE,
		locator,
		note,
		upstream: { kind: "no_upstream", reason: NO_UPSTREAM },
	};
}

/** 十二宫一太岁这一组与勾绞：大运也论，出处是《渊海子平》论大运（作者按此裁定）。 */
const YUANHAI_DAYUN = wiki(
	"渊海子平",
	"#453 校对裁定二：《渊海子平》论大运",
	"论大运一段把勾绞、丧门、吊客、病、死、官符、白虎并列为推大运的诸煞；作者 2026-12-03 裁定按此大运也论（author_guidance: AstroZi, 2026-12-03）。查表仍按《三命通会》（tableRef）。同句「孤害」所指不明，孤辰寡宿不随之加大运。",
	["更兼孤害、空亡、勾绞、丧门、吊客、宅墓、病、死、官符、白虎诸杀推之，其验如神。"],
);

/** 流年那条之外再出一条只论大运的同表查法：查表出处不变，岁运出处换成 #453 校对裁定二。 */
function withDayun(method: LuckShenShaMethod): LuckShenShaMethod[] {
	return [method, { ...method, id: `${method.id}:dayun`, applies: DY, ...YUANHAI_DAYUN }];
}

const XINGNIAN = "「行年」按流年读（卷三论驿马「小运及行年合驿马」例作「小运及太岁至亥」）。";
const SANG_DIAO = smth(
	"juan03/023-总论诸神煞.txt",
	"卷三·总论诸神煞（丧吊煞）",
	"命前二辰为丧门、命后二辰为吊客；十二宫一太岁歌「三丧十一吊」，「不惟命犯不吉，流年尤凶」。「命」按生年支读，流年支落在此位为犯。",
	["取命前二辰为丧门", "命后二辰为吊客", "三丧十一吊来临", "不惟命犯不吉，流年尤凶"],
);
const GOU_JIAO = smth(
	"juan03/019-论勾绞.txt",
	"卷三·论勾绞",
	`阳男阴女命前三辰为勾、命后三辰为绞，阴男阳女反之；原文「命后一三辰」的「一」按衍字读，例「甲子阳命人，卯为勾，酉为绞」可证。「行年至此」亦论，${XINGNIAN}`,
	[
		"阳男阴女，命前三辰为勾；命后一三辰为绞；阴男阳女，命前三辰为绞，命后三辰为勾",
		"假令甲子阳命人，卯为勾，酉为绞；乙丑阴命人，辰为绞，戌为勾",
		"行年至此，亦主口舌刑狱等事",
	],
);
const GUANFU = smth(
	"juan03/023-总论诸神煞.txt",
	"卷三·总论诸神煞（十二宫一太岁歌）",
	"十二宫一太岁歌「五官六死」把官符排在第五宫，即年支前四位。同段官符煞正文作「取太岁前五辰」（年支前五位，与死符同位），两说不合；取歌诀按 author_guidance: AstroZi, 2026-12-03（#453 裁定二），正文一说不建。",
	["五官六死十二病", "不惟命犯不吉，流年尤凶"],
);

const GROUP_DAYUN = "大运按《渊海子平》论大运也论（#453 校对裁定二，出处见 `:dayun` 查法）。";
const GROUP_COLUMNS = `流年按《三命通会》；${GROUP_DAYUN}`;

const BAIHU_SUIHOU = wiki(
	"协纪卷三",
	"#453 校对裁定四：《协纪辨方书》卷三（白虎，引《人元秘枢经》「常居岁后四辰」）",
	"岁后四辰即年支前八位（十二宫一太岁的第九宫）；按 #453 校对裁定一从生年支数，与丧门、官符同一框架。原文是方位神煞，三说并列按 author_guidance: AstroZi, 2026-12-03。",
	["白虎者歲中凶神也常居歲後四辰"],
);
const BAIHU_ZAISHA = wiki(
	"三命通会卷三",
	"#453 校对裁定四：《三命通会》四库本卷三·论灾煞题下小注（「一名白虎煞」）",
	"白虎同灾煞，查表即原局灾煞（年支三合冲将星，tableRef）。这条小注作者本没有；小注又说「申子辰全遇午方是白虎」，四柱全会三合的条件不建，只按灾煞查。三说并列按 author_guidance: AstroZi, 2026-12-03。",
	["一名白虎煞余見申子辰全遇午方是白虎與災煞微不同"],
);
const BAIHU_TAISHEN = wiki(
	"三命通会卷三",
	"#453 校对裁定四：《三命通会》四库本卷三·子午卯酉四宫互换神煞小注（「白虎煞即五行胎神」）",
	"以年柱纳音五行的胎位为白虎（小注例「庚申庚寅之木见癸酉日时」：木胎在酉）；例句没说以哪柱起查，按年柱。胎位按卷一纳音长生（土随水，tableRef）。这节作者本缺。三说并列按 author_guidance: AstroZi, 2026-12-03。",
	["白虎煞即五行胎神是也如庚申庚寅之木見癸酉日時之類", "白虎胎神氣象豪"],
);

const BAIHU_NAYIN_WANG = wiki(
	"五行精纪",
	"#453：《五行精纪》第廿三卷·白虎杀（「位在纳音旺处对宫」）",
	"以年柱纳音五行的帝旺位之对冲为白虎：水土见午、金见卯、木见酉、火见子。原文另说「克命凶……不克身五行生旺者，不用」，克身与否的条件不建，只出位置。外部考证所说的这一说 2026-12-04 补钉原文；与另三说并列，不定默认，按 author_guidance: AstroZi, 2026-12-03（#453 校对裁定四）。",
	[
		"【白虎杀】（位在纳音旺处对宫）",
		"水土须来午上寻，金人切忌卯来侵，木居酉位火居子，克命凶为白虎神。",
	],
);
/** 纳音五行帝旺位的对冲（原文直给：水土午、金卯、木酉、火子）。 */
const NAYIN_WANG_CHONG: Readonly<Record<ReturnType<typeof nayinElementOf>, BranchName>> = {
	水: "午",
	土: "午",
	金: "卯",
	木: "酉",
	火: "子",
};

const BAIHU: readonly LuckShenShaMethod[] = [
	byYear("suihou4", BOTH, BAIHU_SUIHOU, yearShift(8)),
	...defaultMethodsOf(getShenShaEntry("灾煞")).map((method) => ({
		...luckOf("白虎", method, BOTH, BAIHU_ZAISHA),
		id: `zaisha:${method.id}`,
	})),
	{
		...byYear("taishen:Y", BOTH, NAYIN_SHENG, (chart) => [
			shiftBranch(NAYIN_CHANGSHENG[nayinElementOf(chart.Y.stem, chart.Y.branch)], -2),
		]),
		...BAIHU_TAISHEN,
	},
	byYear("nayin-wang-chong:Y", BOTH, BAIHU_NAYIN_WANG, (chart) => [
		NAYIN_WANG_CHONG[nayinElementOf(chart.Y.stem, chart.Y.branch)],
	]),
];

/** 宅墓煞查表：四库本《三命通会》卷三总论诸神煞（作者本「命前五辰为灾」两处「灾」是「宅」之讹）。 */
export const ZHAIMU_TABLE: ShenShaTableQuote = {
	sourceFile: WIKI_EXCERPT_OF.三命通会卷三补,
	quote: ["宅墓煞　命前五辰為宅命後五辰為墓"],
	sourceRef: {
		document: WIKI_DOCUMENTS.三命通会卷三补,
		locator: "卷三·總論諸神煞（宅墓煞）",
		note: "命前五辰为宅、命后五辰为墓；「命」按生年支读（同丧吊，#453 校对裁定一）。作者本 `juan03/023-总论诸神煞.txt` 作「命前五辰为灾」「来破本命之灾」，「灾」是「宅」的讹字，四库本作「宅」。",
		upstream: { kind: "no_upstream", reason: WIKI_UPSTREAM },
	},
};
/** 岁运目录里只作查表依据、不挂在岁运出处上的原文，供逐字核对。 */
export const LUCK_SHEN_SHA_TABLE_QUOTES: readonly ShenShaTableQuote[] = [ZHAIMU_TABLE];
const ZHAIMU_LUCK = wiki(
	"渊海子平",
	"《渊海子平》论太岁吉凶、论大运（并见《三命通会》卷二·论太岁「宅墓、病死、官符、丧吊、白虎……诸凶煞并临」）",
	"论太岁、论大运两段都把宅墓列为岁运并临的诸杀，所以大运、流年都论。查表见 tableRef。",
	[
		"加以勾绞、空亡、咸池、宅墓、病符、死符、白虎、阳刃诸杀併临",
		"更兼孤害、空亡、勾绞、丧门、吊客、宅墓、病、死、官符、白虎诸杀推之",
	],
);
const ZHAIMU: readonly LuckShenShaMethod[] = [
	{
		id: "zhai:year-branch",
		by: "Y",
		applies: BOTH,
		...ZHAIMU_LUCK,
		tableRef: ZHAIMU_TABLE.sourceRef,
		targets: yearShift(5),
	},
	{
		id: "mu:year-branch",
		by: "Y",
		applies: BOTH,
		...ZHAIMU_LUCK,
		tableRef: ZHAIMU_TABLE.sourceRef,
		targets: yearShift(-5),
	},
];

/** 原文明说岁运也论的条目，按原文只论原文说的岁运柱。 */
const EXPLICIT: readonly LuckShenShaEntry[] = [
	{
		name: "天乙贵人",
		status: "sourced",
		note: `查表与起查柱同原局（年干、日干）。大运、流年都论。${XINGNIAN}`,
		methods: fromNatal(
			"天乙贵人",
			["year-stem", "day-stem"],
			BOTH,
			smth(
				"juan03/005-论天乙贵人.txt",
				"卷三·论天乙贵人",
				`「大小运行年至此，亦主迁官进财」：大运、流年行至贵人支亦论。${XINGNIAN}`,
				["大小运行年至此，亦主迁官进财"],
			),
		),
	},
	{
		name: "驿马",
		status: "sourced",
		note: `三合查表与起查柱同原局默认（年支、日支）；按地支分类的口径不套岁运。${XINGNIAN}`,
		methods: fromNatal(
			"驿马",
			["sanhe:Y", "sanhe:D"],
			BOTH,
			smth(
				"juan03/003-论驿马.txt",
				"卷三·论驿马",
				`「大小运行年至此，主得官及迁改之喜」：大运、流年行至驿马支亦论。原文另说小运、行年「合」驿马，合不是同支，不在本表。${XINGNIAN}`,
				["大小运行年至此，主得官及迁改之喜", "小运及太岁至亥"],
			),
		),
	},
	{
		name: "元辰",
		status: "sourced",
		note: "查表同原局（年支冲前冲后一位，分阳男阴女），需性别。大运、流年都论。",
		methods: fromNatal(
			"元辰",
			["year-branch"],
			BOTH,
			smth(
				"juan03/015-论元辰.txt",
				"卷三·论元辰",
				"「若岁运临之」「大运逢之，十年可畏」。同节所引徐子平「岁运复遇，谓之犯元辰」说的是七煞元辰（甲见申庚之类），不是冲前冲后一位的元辰，不引。",
				["若岁运临之", "大运逢之，十年可畏"],
			),
		),
	},
	{
		name: "孤辰",
		status: "sourced",
		note: "查表同原局（年支所在方进前一辰）。原文只说小运、太岁，所以只查流年。",
		methods: fromNatal(
			"孤辰",
			["year-branch"],
			LN,
			smth(
				"juan03/020-论孤辰寡宿.txt",
				"卷三·论孤辰寡宿",
				"引古赋「岁星莫犯于孤辰」，下文「盖言小运、太岁不可犯之」。",
				["岁星莫犯于孤辰", "盖言小运、太岁不可犯之"],
			),
		),
	},
	{
		name: "寡宿",
		status: "sourced",
		note: "查表同原局（年支所在方退后一辰）。原文只说小运、太岁，所以只查流年。",
		methods: fromNatal(
			"寡宿",
			["year-branch"],
			LN,
			smth(
				"juan03/020-论孤辰寡宿.txt",
				"卷三·论孤辰寡宿",
				"引古赋「天年忌逢于寡宿」，下文「盖言小运、太岁不可犯之」。",
				["天年忌逢于寡宿", "盖言小运、太岁不可犯之"],
			),
		),
	},
	{
		name: "天罗",
		status: "sourced",
		note: "查表与起查柱同原局（戌亥互见，年柱、日柱起查）。原文只说「行运」，所以只查大运。",
		methods: fromNatal(
			"天罗",
			["year-branch", "day-branch"],
			DY,
			smth(
				"juan03/021-论天罗地网.txt",
				"卷三·论天罗地网",
				"「人命带此……行运至此，亦如之」：大运行至天罗、地网亦论。",
				["行运至此，亦如之"],
			),
		),
	},
	{
		name: "地网",
		status: "sourced",
		note: "查表与起查柱同原局（辰巳互见，年柱、日柱起查）。原文只说「行运」，所以只查大运。",
		methods: fromNatal(
			"地网",
			["year-branch", "day-branch"],
			DY,
			smth(
				"juan03/021-论天罗地网.txt",
				"卷三·论天罗地网",
				"「人命带此……行运至此，亦如之」：大运行至天罗、地网亦论。",
				["行运至此，亦如之"],
			),
		),
	},
	{
		name: "丧门",
		status: "sourced",
		note: `年支前二位（「命前二辰」，按生年支数，#453 校对裁定一「按书」）。${GROUP_COLUMNS}`,
		methods: withDayun(byYear("year-branch", LN, SANG_DIAO, yearShift(2))),
	},
	{
		name: "吊客",
		status: "sourced",
		note: `年支后二位（「命后二辰」，按生年支数）。${GROUP_COLUMNS}`,
		methods: withDayun(byYear("year-branch", LN, SANG_DIAO, yearShift(-2))),
	},
	{
		name: "病符",
		status: "sourced",
		note: `年支后一位（太岁后一辰）。${GROUP_COLUMNS}${XINGNIAN}`,
		methods: withDayun(
			byYear(
				"year-branch",
				LN,
				smth(
					"juan03/023-总论诸神煞.txt",
					"卷三·总论诸神煞（病符煞）",
					`取太岁后一辰；「行年遇之，亦然」。歌「十二病」同位。${XINGNIAN}`,
					["病符煞。取太岁后一辰，是犯者多疾病。行年遇之，亦然"],
				),
				yearShift(-1),
			),
		),
	},
	{
		name: "死符",
		status: "sourced",
		note: `病符对冲，即年支前五位。正文只说「月时日犯之」，流年据十二宫一太岁歌「五官六死」「流年尤凶」。${GROUP_DAYUN}`,
		methods: withDayun(
			byYear(
				"year-branch",
				LN,
				smth(
					"juan03/023-总论诸神煞.txt",
					"卷三·总论诸神煞（死符煞，并十二宫一太岁歌）",
					"取病符对冲；歌「六死」同位，「不惟命犯不吉，流年尤凶」。",
					["死符煞。取病符对冲", "五官六死十二病", "不惟命犯不吉，流年尤凶"],
				),
				yearShift(5),
			),
		),
	},
	{
		name: "官符",
		status: "sourced",
		note: `年支前四位（歌「五官」第五宫）。正文「太岁前五辰」与歌差一位，按作者裁定取歌（#453 裁定二）。${GROUP_COLUMNS}`,
		methods: withDayun(byYear("year-branch", LN, GUANFU, yearShift(4))),
	},
	{
		name: "勾",
		status: "sourced",
		note: `年支前后三位，分阳男阴女，需性别。${GROUP_COLUMNS}`,
		methods: withDayun(
			byYear("year-branch", LN, GOU_JIAO, (chart) => [
				shiftBranch(chart.Y.branch, isForwardOf(chart, "勾绞") ? 3 : -3),
			]),
		),
	},
	{
		name: "绞",
		status: "sourced",
		note: `年支前后三位，与勾相对，分阳男阴女，需性别。${GROUP_COLUMNS}`,
		methods: withDayun(
			byYear("year-branch", LN, GOU_JIAO, (chart) => [
				shiftBranch(chart.Y.branch, isForwardOf(chart, "勾绞") ? -3 : 3),
			]),
		),
	},
	{
		name: "宅墓煞",
		status: "sourced",
		methods: ZHAIMU,
		note: "年支前五位为宅、后五位为墓（「命」按生年支数，#453 校对裁定一）；查表出四库本《三命通会》卷三（作者本两处「灾」是「宅」之讹）。大运、流年都论：《渊海子平》论太岁、论大运与《三命通会》卷二论太岁都列宅墓为岁运并临诸煞。原局不建：原文只说「怕宅墓受岁劫等煞来破」，是岁运来犯。",
	},
	{
		name: "白虎",
		status: "contested",
		methods: BAIHU,
		note: "作者 2026-12-01 定白虎归岁运（#442 裁定七）；2026-12-03 定三说并列、不定默认（#453 校对裁定四），要指名查法。2026-12-04 补钉第四说原文，同样并列、不定默认。四说：岁后四辰（`suihou4`，《协纪辨方书》卷三；四库本《星学大成》卷三駕前歌「九白虎」同位）、同灾煞（`zaisha:sanhe:Y`，四库本《三命通会》卷三论灾煞小注）、五行胎神（`taishen:Y`，四库本卷三子午卯酉四宫小注）、纳音旺位对宫（`nayin-wang-chong:Y`，《五行精纪》第廿三卷）。前三处原文钉在 `docs/sources/shensha-wikisource-excerpt-20261203.txt`，第四处钉在 `docs/sources/shensha-wikisource-excerpt-20261204.txt`。大运、流年都论按《渊海子平》（#453 校对裁定二）。",
	},
];

/** 原局 `sourced` 神煞里岁运目录收不下的：只看日柱整柱、要四柱三干齐见，或要整柱干支相见。 */
export const LUCK_NOT_APPLICABLE: Readonly<Record<string, string>> = {
	天赦: "只看日柱整柱（春戊寅等）。",
	十恶大败: "只看日柱整柱，原文「当以日上见之为是，其余不论」。",
	魁罡: "原文成格「须日位」；卷六日贵、日德两格下说「运遇魁罡」「运至魁罡」为忌，是那两格的断语，不作通用岁运神煞。",
	三奇: "要四柱天干三干齐见，不是一根柱的事。",
	学堂: "要整柱相见（地支在纳音长生位、且该柱纳音同五行，如金命见辛巳）；岁运目录按干或支单独命中，收不下整柱条件。",
	词馆: "要整柱相见（地支在纳音临官位、且该柱纳音同五行，如金命见壬申）；岁运目录按干或支单独命中，收不下整柱条件。",
};

/**
 * 套用裁定一、但原文本来就说岁运也论的原局神煞：出处改引原文，查法仍是原局默认查法、大运流年都论。
 * 原文只说「行运」（大运）的，流年一侧仍按裁定一，写在 note 里。
 */
const RULING_WITH_TEXT: Readonly<Record<string, LuckRef>> = {
	禄神: smth(
		"juan02/013-论大运.txt",
		"卷二·论大运",
		"「凡行运至临官、帝旺上，太岁持之」：临官即禄位，大运行至禄位、太岁同到亦论。流年单独见禄，原文没说，按 author_guidance: AstroZi, 2026-12-03（#453 裁定一）。",
		["凡行运至临官、帝旺上，太岁持之"],
	),
	羊刃: smth(
		"juan06/072-论阳刃前论羊刃煞与此参看.txt",
		"卷六·论阳刃（并见卷二·论太岁「谓之岁运并临，独羊刃、七煞为凶」）",
		"「流年岁运再遇羊刃，是谓并临」「岁运复遇刃煞」：大运、流年遇羊刃都论。",
		["流年岁运再遇羊刃，是谓并临", "岁运复遇刃煞"],
	),
	咸池: smth(
		"juan02/015-论太岁.txt",
		"卷二·论太岁（并见《渊海子平》论太岁吉凶「咸池、宅墓……诸杀併临」）",
		"论太岁把咸池列为与太岁并临的凶煞：流年见咸池有原文。大运原文没说，按 author_guidance: AstroZi, 2026-12-03（#453 裁定一）。",
		["更加以勾林、元亡、咸池、孤苦、宅墓、病死、官符、丧吊、白虎、羊刃、暴败、天厄诸凶煞并临"],
	),
	暗金的煞: smth(
		"juan03/016-论暗金的煞.txt",
		"卷三·论暗金的煞",
		"「人命逢之，固所不宜；岁逢之，亦主孝服哭声」：流年见此煞有原文。大运原文没说，按 author_guidance: AstroZi, 2026-12-03（#453 裁定一）。",
		["人命逢之，固所不宜；岁逢之，亦主孝服哭声"],
	),
	华盖: smth(
		"juan02/013-论大运.txt",
		"卷二·论大运",
		"「凡行运至夹贵、华盖、贵人，六合上……皆主善庆」：大运行至华盖亦论。流年原文没说，按 author_guidance: AstroZi, 2026-12-03（#453 裁定一）。",
		["凡行运至夹贵、华盖、贵人，六合上", "皆主善庆"],
	),
};

function rulingRef(entry: ShenShaEntry, method: ShenShaMethod): LuckRef {
	return (
		RULING_WITH_TEXT[entry.name] ?? {
			sourceFile: method.sourceFile,
			quote: method.quote,
			sourceRef: guidanceRef(
				"#453 裁定一",
				"原文没说此煞岁运也论；原局查法一律套到大运、流年按作者裁定。查表出处见 tableRef，quote 是查表原文。",
			),
		}
	);
}

/** 原局 `sourced` 神煞（`EXPLICIT` 以外）：按作者裁定一律套到大运、流年，查法全取原局默认查法。 */
function byRuling(entry: ShenShaEntry): LuckShenShaEntry {
	const methods = defaultMethodsOf(entry).map((method) =>
		luckOf(entry.name, method, BOTH, rulingRef(entry, method)),
	);
	const basis =
		entry.name in RULING_WITH_TEXT
			? "原文也说岁运论（出处见 sourceRef），大运、流年都论"
			: `按 ${RULING_ONE}（#453 裁定一）一律套到大运、流年`;
	return { name: entry.name, status: "sourced", note: `${entry.note}岁运：${basis}。`, methods };
}

const EXPLICIT_BY_NAME: ReadonlyMap<string, LuckShenShaEntry> = new Map(
	EXPLICIT.map((entry) => [entry.name, entry]),
);
const NATAL_NAMES: ReadonlySet<string> = new Set(SHEN_SHA_CATALOG.map((entry) => entry.name));

function luckEntryOf(natal: ShenShaEntry): readonly LuckShenShaEntry[] {
	const explicit = EXPLICIT_BY_NAME.get(natal.name);
	if (explicit !== undefined) return [explicit];
	if (natal.status !== "sourced" || natal.name in LUCK_NOT_APPLICABLE) return [];
	return [byRuling(natal)];
}

/** 岁运神煞目录：先按原局目录顺序，再接岁运独有的条目。 */
export const LUCK_SHEN_SHA_CATALOG: readonly LuckShenShaEntry[] = [
	...SHEN_SHA_CATALOG.flatMap(luckEntryOf),
	...EXPLICIT.filter((entry) => !NATAL_NAMES.has(entry.name)),
];

const BY_NAME: ReadonlyMap<string, LuckShenShaEntry> = new Map(
	LUCK_SHEN_SHA_CATALOG.map((entry) => [entry.name, entry]),
);

/** 要性别才能查的岁运条目。 */
export const LUCK_SHEN_SHA_NEEDS_GENDER: readonly string[] = ["元辰", "勾", "绞"];

export function getLuckShenShaEntry(name: string): LuckShenShaEntry {
	const entry = BY_NAME.get(name);
	if (entry === undefined) throw new Error(`SHEN_SHA_LUCK_UNKNOWN: 岁运目录里没有「${name}」`);
	return entry;
}

function luckDefaultMethodsOf(entry: LuckShenShaEntry): readonly LuckShenShaMethod[] {
	if (entry.defaultMethodIds === undefined) return entry.methods;
	return entry.methods.filter((method) => entry.defaultMethodIds!.includes(method.id));
}

function luckHitOf(
	name: string,
	method: LuckShenShaMethod,
	chart: ShenShaChart,
	luck: LuckPillarInput,
): LuckShenShaHit[] {
	if (!method.applies.includes(luck.column)) return [];
	const targets = method.targets(chart);
	const on = targets.includes(luck.ganZhi.stem)
		? "stem"
		: targets.includes(luck.ganZhi.branch)
			? "branch"
			: null;
	if (on === null) return [];
	return [
		{
			name,
			luck: luck.column,
			by: method.by,
			on,
			method: method.id,
			sourceRef: method.sourceRef,
			tableRef: method.tableRef,
		},
	];
}

export interface LuckShenShaQueryOptions {
	/** 盘上没有性别时，须显式声明跳过要性别的条目（元辰、勾、绞）；否则报错。 */
	readonly skipGenderDependent?: boolean;
}

/** 默认查询：一根岁运柱带哪些 `sourced` 岁运神煞。缺性别且未声明跳过时报 `SHEN_SHA_NEEDS_GENDER`。 */
export function getLuckShenShaHits(
	chart: ShenShaChart,
	luck: LuckPillarInput,
	options: LuckShenShaQueryOptions = {},
): LuckShenShaHit[] {
	const skip = chart.gender === undefined && options.skipGenderDependent === true;
	return LUCK_SHEN_SHA_CATALOG.filter(
		(entry) =>
			entry.status === "sourced" && !(skip && LUCK_SHEN_SHA_NEEDS_GENDER.includes(entry.name)),
	).flatMap((entry) =>
		luckDefaultMethodsOf(entry).flatMap((method) => luckHitOf(entry.name, method, chart, luck)),
	);
}

/** 指名查法查一条岁运神煞。`unresolved` 没有查法，直接报错；`contested` 须给出查法 id。 */
export function getLuckShenShaHitsByMethod(
	name: string,
	methodId: string,
	chart: ShenShaChart,
	luck: LuckPillarInput,
): LuckShenShaHit[] {
	const entry = getLuckShenShaEntry(name);
	const method = entry.methods.find((candidate) => candidate.id === methodId);
	if (method === undefined)
		throw new Error(
			`SHEN_SHA_NO_METHOD: 岁运「${name}」状态 ${entry.status}，没有查法 ${methodId}`,
		);
	return luckHitOf(name, method, chart, luck);
}
