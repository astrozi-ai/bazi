/**
 * 岁运神煞（#453）：「哪一步大运、哪一年流年带哪个神煞」的确定性查询，逐条带出处。
 *
 * 两类条目，每条查法带两处出处：
 *   - 原文明说岁运也论的（天乙、驿马、元辰、孤辰寡宿、天罗地网，与岁运独有的丧门、吊客、病符、死符、
 *     官符、勾、绞）：`sourceRef`／`quote` 是原文说此煞岁运也论的那句（如卷三论元辰「若岁运临之」），
 *     只在原文说的岁运柱上论。丧门这一组与勾绞，《三命通会》只说流年；作者 2026-12-03 裁定按《渊海子平》
 *     论大运也论大运（#453 校对裁定二），另出一条 `:dayun` 查法，出处注这条裁定。
 *   - 白虎：三说并列（`contested`，#453 校对裁定四），要指名查法。
 *   - 其余原局 `sourced` 神煞：原文没说岁运也论，按作者裁定一律套到大运、流年
 *     （author_guidance: AstroZi, 2026-12-03，#453 裁定一）。`sourceRef` 是这条裁定，`quote` 是原局查表的原文。
 * `tableRef` 是查表本身的出处。与原局目录同名的条目直接复用原局查法（`./shensha.ts` 的 `targets`），
 * 不另抄表；岁运独有的条目查表与岁运出处同在一段原文。起查柱不变，目标换成大运、流年的干支。
 * 原局只看日柱整柱、要三干齐见的神煞（`LUCK_NOT_APPLICABLE`）落不到一根岁运柱上，不套。
 *
 * 三种状态与原局目录一致：`sourced` 进默认查询；`contested` 并列查法、要指名；`unresolved` 无查法。
 * 「行年」按流年读：卷三论驿马同段「小运及行年合驿马」，例作「小运及太岁至亥」。小运不在本表。
 * 只出「哪柱带哪个神煞」，不出吉凶断语。
 */
import type { BranchName, ElementName, StemName, TableSourceRef } from "@iching/core";
import { NAYIN_ELEMENTS, NAYIN_TABLE } from "../chart/constants.ts";
import {
  defaultMethodsOf,
  getShenShaEntry,
  isForwardOf,
  SHEN_SHA_CATALOG,
  type ShenShaChart,
  type ShenShaEntry,
  type ShenShaGanZhi,
  type ShenShaMethod,
  type ShenShaPillar,
  type ShenShaStatus,
  type ShenShaTarget,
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
const NO_UPSTREAM = "AstroZi 与公开 bazi 旧神煞表的岁运口径都没有出处（#453 补充），只当线索；本条按《三命通会》原文建。";

type LuckRef = Pick<LuckShenShaMethod, "sourceRef" | "sourceFile" | "quote">;

function smth(file: string, locator: string, note: string, quote: readonly string[]): LuckRef {
  return {
    sourceFile: `${SMTH_DIR}/${file}`,
    quote,
    sourceRef: { document: SMTH_DOCUMENT, locator, note, upstream: { kind: "no_upstream", reason: NO_UPSTREAM } },
  };
}

const BRANCH_ORDER: readonly BranchName[] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
function shiftBranch(branch: BranchName, offset: number): BranchName {
  return BRANCH_ORDER[(BRANCH_ORDER.indexOf(branch) + offset + 120) % 12]!;
}

// ---------------------------------------------------------------- 查法构件

/** 复用原局目录同名条目的查法：起查柱、目标地支、查表出处都取原局那条。 */
function fromNatal(name: string, methodIds: readonly string[], applies: readonly LuckColumn[], ref: LuckRef): LuckShenShaMethod[] {
  const entry = getShenShaEntry(name);
  return methodIds.map((id) => luckOf(name, entry.methods.find((candidate) => candidate.id === id), applies, ref));
}

function luckOf(name: string, method: ShenShaMethod | undefined, applies: readonly LuckColumn[], ref: LuckRef): LuckShenShaMethod {
  if (method?.targets === undefined || method.by === null) throw new Error(`SHEN_SHA_LUCK_NO_TARGETS: 「${name}」${method?.id ?? "?"} 不是按起查柱推目标干支的查法`);
  return { id: method.id, by: method.by, applies, ...ref, tableRef: method.sourceRef, targets: method.targets };
}

/** 岁运独有的查法：以年支起查，查表出处就是岁运出处。 */
function byYear(id: string, applies: readonly LuckColumn[], ref: LuckRef, targets: (chart: ShenShaChart) => readonly BranchName[]): LuckShenShaMethod {
  return { id, by: "Y", applies, ...ref, tableRef: ref.sourceRef, targets };
}

/** 年支前后数 offset 位（前为正）。 */
const yearShift = (offset: number) => (chart: ShenShaChart): readonly BranchName[] => [shiftBranch(chart.Y.branch, offset)];

// ---------------------------------------------------------------- 条目

const BOTH: readonly LuckColumn[] = ["DY", "LN"];
const LN: readonly LuckColumn[] = ["LN"];
const DY: readonly LuckColumn[] = ["DY"];

const RULING_ONE = "author_guidance: AstroZi, 2026-12-03";

function guidanceRef(locator: string, note: string): TableSourceRef {
  return { document: RULING_ONE, locator, note, upstream: { kind: "no_upstream", reason: NO_UPSTREAM } };
}

/** 十二宫一太岁这一组与勾绞：大运也论，出处是作者按《渊海子平》论大运的裁定。 */
const YUANHAI_DAYUN = guidanceRef(
  "#453 校对裁定二：《渊海子平》论大运",
  "作者 2026-12-03 裁定按《渊海子平》：论大运一段把勾绞、丧门、吊客、病、死、官符、白虎并列为推大运的诸煞，大运也论。《渊海子平》（维基文库本，版本不明）未钉进仓库，只注书名章节；quote 是查表原文（《三命通会》）。同句「孤害」所指不明，孤辰寡宿不随之加大运。",
);

/** 流年那条之外再出一条只论大运的同表查法，出处是 #453 校对裁定二。 */
function withDayun(method: LuckShenShaMethod): LuckShenShaMethod[] {
  return [method, { ...method, id: `${method.id}:dayun`, applies: DY, sourceRef: YUANHAI_DAYUN }];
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
  ["阳男阴女，命前三辰为勾；命后一三辰为绞；阴男阳女，命前三辰为绞，命后三辰为勾", "假令甲子阳命人，卯为勾，酉为绞；乙丑阴命人，辰为绞，戌为勾", "行年至此，亦主口舌刑狱等事"],
);
const GUANFU = smth(
  "juan03/023-总论诸神煞.txt",
  "卷三·总论诸神煞（十二宫一太岁歌）",
  "十二宫一太岁歌「五官六死」把官符排在第五宫，即年支前四位。同段官符煞正文作「取太岁前五辰」（年支前五位，与死符同位），两说不合；取歌诀按 author_guidance: AstroZi, 2026-12-03（#453 裁定二），正文一说不建。",
  ["五官六死十二病", "不惟命犯不吉，流年尤凶"],
);

const GROUP_DAYUN = "大运按《渊海子平》论大运也论（#453 校对裁定二，出处见 `:dayun` 查法）。";
const GROUP_COLUMNS = `流年按《三命通会》；${GROUP_DAYUN}`;

/** 纳音五行长生位：卷一「土生申…水生申…火生寅…金生巳…木生亥」（土随水）。胎在长生后十位，即前两位。 */
const NAYIN_CHANGSHENG: Readonly<Record<ElementName, BranchName>> = { 木: "亥", 火: "寅", 土: "申", 金: "巳", 水: "申" };

function nayinElementOf(stem: StemName, branch: BranchName): ElementName {
  const element = NAYIN_ELEMENTS[NAYIN_TABLE[`${stem}${branch}`] ?? ""];
  if (element === undefined) throw new Error(`SHEN_SHA_LUCK_NAYIN: ${stem}${branch} 查不到纳音五行`);
  return element;
}

const BAIHU_SUIHOU = guidanceRef(
  "#453 校对裁定四：《协纪辨方书》卷三（白虎，引《人元秘枢经》「常居岁后四辰」）",
  "岁后四辰即十二宫一太岁的第九宫（年支前八位）；按 #453 校对裁定一从生年支数，与丧门、官符同一框架。《协纪辨方书》未钉进仓库，只注书名卷次；quote 是钉住的十二宫一太岁歌。",
);
const BAIHU_ZAISHA = guidanceRef(
  "#453 校对裁定四：《三命通会》四库本卷三·论灾煞题下小注（「一名白虎煞」）",
  "白虎同灾煞，查表即原局灾煞（年支三合冲将星，tableRef）。四库本小注作者本没有，未钉进仓库，只注书名章节。",
);
const BAIHU_TAISHEN = guidanceRef(
  "#453 校对裁定四：《三命通会》四库本卷三·子午卯酉四宫互换神煞小注（「白虎煞即五行胎神」）",
  "以年柱纳音五行的胎位为白虎（小注例「庚申庚寅之木见癸酉日时」：木胎在酉）；例句没说以哪柱起查，按年柱。胎位按卷一纳音长生（土随水）。四库本这节作者本缺，未钉进仓库，只注书名章节。",
);
const TAISUI_SONG = smth(
  "juan03/023-总论诸神煞.txt",
  "卷三·总论诸神煞（十二宫一太岁歌）",
  "十二宫一太岁：生年支为第一宫顺数，三丧、五官、六死、十一吊、十二病。歌里没有白虎；第九宫为白虎出自《协纪辨方书》（见 sourceRef）。",
  ["五官六死十二病，三丧十一吊来临"],
);
const NAYIN_SHENG = smth("juan01/006-释六十甲子性质吉凶.txt", "卷一·释六十甲子性质吉凶", "纳音五行长生：土、水生申，火生寅，金生巳，木生亥。", [
  "土生申而不生于庚申",
  "水生申而不生于戊申",
  "火生寅而不生于甲寅",
  "金生巳而不生于乙巳",
  "木生亥而不生辛亥",
]);

const BAIHU: readonly LuckShenShaMethod[] = [
  { ...byYear("suihou4", BOTH, TAISUI_SONG, yearShift(8)), sourceRef: BAIHU_SUIHOU },
  ...defaultMethodsOf(getShenShaEntry("灾煞")).map((method) => ({ ...luckOf("白虎", method, BOTH, { sourceFile: method.sourceFile, quote: method.quote, sourceRef: BAIHU_ZAISHA }), id: `zaisha:${method.id}` })),
  { ...byYear("taishen:Y", BOTH, NAYIN_SHENG, (chart) => [shiftBranch(NAYIN_CHANGSHENG[nayinElementOf(chart.Y.stem, chart.Y.branch)], -2)]), sourceRef: BAIHU_TAISHEN },
];

/** 原文明说岁运也论的条目，按原文只论原文说的岁运柱。 */
const EXPLICIT: readonly LuckShenShaEntry[] = [
  { name: "天乙贵人", status: "sourced", note: `查表与起查柱同原局（年干、日干）。大运、流年都论。${XINGNIAN}`, methods: fromNatal("天乙贵人", ["year-stem", "day-stem"], BOTH,
    smth("juan03/005-论天乙贵人.txt", "卷三·论天乙贵人", `「大小运行年至此，亦主迁官进财」：大运、流年行至贵人支亦论。${XINGNIAN}`, ["大小运行年至此，亦主迁官进财"])) },
  { name: "驿马", status: "sourced", note: `三合查表与起查柱同原局默认（年支、日支）；按地支分类的口径不套岁运。${XINGNIAN}`, methods: fromNatal("驿马", ["sanhe:Y", "sanhe:D"], BOTH,
    smth("juan03/003-论驿马.txt", "卷三·论驿马", `「大小运行年至此，主得官及迁改之喜」：大运、流年行至驿马支亦论。原文另说小运、行年「合」驿马，合不是同支，不在本表。${XINGNIAN}`, ["大小运行年至此，主得官及迁改之喜", "小运及太岁至亥"])) },
  { name: "元辰", status: "sourced", note: "查表同原局（年支冲前冲后一位，分阳男阴女），需性别。大运、流年都论。", methods: fromNatal("元辰", ["year-branch"], BOTH,
    smth("juan03/015-论元辰.txt", "卷三·论元辰", "「若岁运临之」「大运逢之，十年可畏」。同节所引徐子平「岁运复遇，谓之犯元辰」说的是七煞元辰（甲见申庚之类），不是冲前冲后一位的元辰，不引。", ["若岁运临之", "大运逢之，十年可畏"])) },
  { name: "孤辰", status: "sourced", note: "查表同原局（年支所在方进前一辰）。原文只说小运、太岁，所以只查流年。", methods: fromNatal("孤辰", ["year-branch"], LN,
    smth("juan03/020-论孤辰寡宿.txt", "卷三·论孤辰寡宿", "引古赋「岁星莫犯于孤辰」，下文「盖言小运、太岁不可犯之」。", ["岁星莫犯于孤辰", "盖言小运、太岁不可犯之"])) },
  { name: "寡宿", status: "sourced", note: "查表同原局（年支所在方退后一辰）。原文只说小运、太岁，所以只查流年。", methods: fromNatal("寡宿", ["year-branch"], LN,
    smth("juan03/020-论孤辰寡宿.txt", "卷三·论孤辰寡宿", "引古赋「天年忌逢于寡宿」，下文「盖言小运、太岁不可犯之」。", ["天年忌逢于寡宿", "盖言小运、太岁不可犯之"])) },
  { name: "天罗", status: "sourced", note: "查表与起查柱同原局（戌亥互见，年柱、日柱起查）。原文只说「行运」，所以只查大运。", methods: fromNatal("天罗", ["year-branch", "day-branch"], DY,
    smth("juan03/021-论天罗地网.txt", "卷三·论天罗地网", "「人命带此……行运至此，亦如之」：大运行至天罗、地网亦论。", ["行运至此，亦如之"])) },
  { name: "地网", status: "sourced", note: "查表与起查柱同原局（辰巳互见，年柱、日柱起查）。原文只说「行运」，所以只查大运。", methods: fromNatal("地网", ["year-branch", "day-branch"], DY,
    smth("juan03/021-论天罗地网.txt", "卷三·论天罗地网", "「人命带此……行运至此，亦如之」：大运行至天罗、地网亦论。", ["行运至此，亦如之"])) },
  { name: "丧门", status: "sourced", note: `年支前二位（「命前二辰」，按生年支数，#453 校对裁定一「按书」）。${GROUP_COLUMNS}`, methods: withDayun(byYear("year-branch", LN, SANG_DIAO, yearShift(2))) },
  { name: "吊客", status: "sourced", note: `年支后二位（「命后二辰」，按生年支数）。${GROUP_COLUMNS}`, methods: withDayun(byYear("year-branch", LN, SANG_DIAO, yearShift(-2))) },
  { name: "病符", status: "sourced", note: `年支后一位（太岁后一辰）。${GROUP_COLUMNS}${XINGNIAN}`, methods: withDayun(byYear("year-branch", LN,
    smth("juan03/023-总论诸神煞.txt", "卷三·总论诸神煞（病符煞）", `取太岁后一辰；「行年遇之，亦然」。歌「十二病」同位。${XINGNIAN}`, ["病符煞。取太岁后一辰，是犯者多疾病。行年遇之，亦然"]), yearShift(-1))) },
  { name: "死符", status: "sourced", note: `病符对冲，即年支前五位。正文只说「月时日犯之」，流年据十二宫一太岁歌「五官六死」「流年尤凶」。${GROUP_DAYUN}`, methods: withDayun(byYear("year-branch", LN,
    smth("juan03/023-总论诸神煞.txt", "卷三·总论诸神煞（死符煞，并十二宫一太岁歌）", "取病符对冲；歌「六死」同位，「不惟命犯不吉，流年尤凶」。", ["死符煞。取病符对冲", "五官六死十二病", "不惟命犯不吉，流年尤凶"]), yearShift(5))) },
  { name: "官符", status: "sourced", note: `年支前四位（歌「五官」第五宫）。正文「太岁前五辰」与歌差一位，按作者裁定取歌（#453 裁定二）。${GROUP_COLUMNS}`, methods: withDayun(byYear("year-branch", LN, GUANFU, yearShift(4))) },
  { name: "勾", status: "sourced", note: `年支前后三位，分阳男阴女，需性别。${GROUP_COLUMNS}`, methods: withDayun(byYear("year-branch", LN, GOU_JIAO, (chart) => [shiftBranch(chart.Y.branch, isForwardOf(chart, "勾绞") ? 3 : -3)])) },
  { name: "绞", status: "sourced", note: `年支前后三位，与勾相对，分阳男阴女，需性别。${GROUP_COLUMNS}`, methods: withDayun(byYear("year-branch", LN, GOU_JIAO, (chart) => [shiftBranch(chart.Y.branch, isForwardOf(chart, "勾绞") ? -3 : 3)])) },
  { name: "白虎", status: "contested", methods: BAIHU, note: "作者 2026-12-01 定白虎归岁运（#442 裁定七）；2026-12-03 定三说并列、不定默认（#453 校对裁定四），要指名查法。三说：岁后四辰（`suihou4`，《协纪辨方书》卷三）、同灾煞（`zaisha:sanhe:Y`，四库本《三命通会》卷三论灾煞小注）、五行胎神（`taishen:Y`，四库本卷三子午卯酉四宫小注）。三处原文都未钉进仓库，只注书名章节。大运、流年都论按《渊海子平》（#453 校对裁定二）。" },
];

/** 原局 `sourced` 神煞里落不到一根岁运柱上的：只看日柱整柱，或要四柱三干齐见。 */
export const LUCK_NOT_APPLICABLE: Readonly<Record<string, string>> = {
  天赦: "只看日柱整柱（春戊寅等）。",
  十恶大败: "只看日柱整柱，原文「当以日上见之为是，其余不论」。",
  魁罡: "原文成格「须日位」；卷六日贵、日德两格下说「运遇魁罡」「运至魁罡」为忌，是那两格的断语，不作通用岁运神煞。",
  三奇: "要四柱天干三干齐见，不是一根柱的事。",
};

/**
 * 套用裁定一、但原文本来就说岁运也论的原局神煞：出处改引原文，查法仍是原局默认查法、大运流年都论。
 * 原文只说「行运」（大运）的，流年一侧仍按裁定一，写在 note 里。
 */
const RULING_WITH_TEXT: Readonly<Record<string, LuckRef>> = {
  禄神: smth("juan02/013-论大运.txt", "卷二·论大运", "「凡行运至临官、帝旺上，太岁持之」：临官即禄位，大运行至禄位、太岁同到亦论。流年单独见禄，原文没说，按 author_guidance: AstroZi, 2026-12-03（#453 裁定一）。", ["凡行运至临官、帝旺上，太岁持之"]),
  羊刃: smth("juan06/072-论阳刃前论羊刃煞与此参看.txt", "卷六·论阳刃（并见卷二·论太岁「谓之岁运并临，独羊刃、七煞为凶」）", "「流年岁运再遇羊刃，是谓并临」「岁运复遇刃煞」：大运、流年遇羊刃都论。", ["流年岁运再遇羊刃，是谓并临", "岁运复遇刃煞"]),
  华盖: smth("juan02/013-论大运.txt", "卷二·论大运", "「凡行运至夹贵、华盖、贵人，六合上……皆主善庆」：大运行至华盖亦论。流年原文没说，按 author_guidance: AstroZi, 2026-12-03（#453 裁定一）。", ["凡行运至夹贵、华盖、贵人，六合上", "皆主善庆"]),
};

function rulingRef(entry: ShenShaEntry, method: ShenShaMethod): LuckRef {
  return RULING_WITH_TEXT[entry.name] ?? {
    sourceFile: method.sourceFile,
    quote: method.quote,
    sourceRef: guidanceRef("#453 裁定一", "原文没说此煞岁运也论；原局查法一律套到大运、流年按作者裁定。查表出处见 tableRef，quote 是查表原文。"),
  };
}

/** 原局 `sourced` 神煞（`EXPLICIT` 以外）：按作者裁定一律套到大运、流年，查法全取原局默认查法。 */
function byRuling(entry: ShenShaEntry): LuckShenShaEntry {
  const methods = defaultMethodsOf(entry).map((method) => luckOf(entry.name, method, BOTH, rulingRef(entry, method)));
  const basis = entry.name in RULING_WITH_TEXT ? "原文也说岁运论（出处见 sourceRef），大运、流年都论" : `按 ${RULING_ONE}（#453 裁定一）一律套到大运、流年`;
  return { name: entry.name, status: "sourced", note: `${entry.note}岁运：${basis}。`, methods };
}

const EXPLICIT_BY_NAME: ReadonlyMap<string, LuckShenShaEntry> = new Map(EXPLICIT.map((entry) => [entry.name, entry]));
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

const BY_NAME: ReadonlyMap<string, LuckShenShaEntry> = new Map(LUCK_SHEN_SHA_CATALOG.map((entry) => [entry.name, entry]));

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

function luckHitOf(name: string, method: LuckShenShaMethod, chart: ShenShaChart, luck: LuckPillarInput): LuckShenShaHit[] {
  if (!method.applies.includes(luck.column)) return [];
  const targets = method.targets(chart);
  const on = targets.includes(luck.ganZhi.stem) ? "stem" : targets.includes(luck.ganZhi.branch) ? "branch" : null;
  if (on === null) return [];
  return [{ name, luck: luck.column, by: method.by, on, method: method.id, sourceRef: method.sourceRef, tableRef: method.tableRef }];
}

export interface LuckShenShaQueryOptions {
  /** 盘上没有性别时，须显式声明跳过要性别的条目（元辰、勾、绞）；否则报错。 */
  readonly skipGenderDependent?: boolean;
}

/** 默认查询：一根岁运柱带哪些 `sourced` 岁运神煞。缺性别且未声明跳过时报 `SHEN_SHA_NEEDS_GENDER`。 */
export function getLuckShenShaHits(chart: ShenShaChart, luck: LuckPillarInput, options: LuckShenShaQueryOptions = {}): LuckShenShaHit[] {
  const skip = chart.gender === undefined && options.skipGenderDependent === true;
  return LUCK_SHEN_SHA_CATALOG
    .filter((entry) => entry.status === "sourced" && !(skip && LUCK_SHEN_SHA_NEEDS_GENDER.includes(entry.name)))
    .flatMap((entry) => luckDefaultMethodsOf(entry).flatMap((method) => luckHitOf(entry.name, method, chart, luck)));
}

/** 指名查法查一条岁运神煞。`unresolved` 没有查法，直接报错；`contested` 须给出查法 id。 */
export function getLuckShenShaHitsByMethod(name: string, methodId: string, chart: ShenShaChart, luck: LuckPillarInput): LuckShenShaHit[] {
  const entry = getLuckShenShaEntry(name);
  const method = entry.methods.find((candidate) => candidate.id === methodId);
  if (method === undefined) throw new Error(`SHEN_SHA_NO_METHOD: 岁运「${name}」状态 ${entry.status}，没有查法 ${methodId}`);
  return luckHitOf(name, method, chart, luck);
}
