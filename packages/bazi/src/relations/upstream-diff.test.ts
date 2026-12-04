/**
 * 关系表 vs 上游逐项 diff。
 *
 * 上游 = AstroZi `packages/bazi-core/src/chart/{branchRelations,supplementalBranchRelations,
 * stemRelations}.ts` @ commit b2d482e6048234c9f7c70619ce795516f1a75ef1。
 * 下面的 `UPSTREAM_TABLES` 是那三份文件里关系常量的逐字抄录（出处标在每张表上），
 * 抄录在 #302 退役上游登记前由其逐文件 sha256 校验核对过；本仓已是上游，抄录随之冻结。
 *
 * 契约：本仓的关系表与上游只允许在 `INTENTIONAL_DIFFERENCES` 列出的地方不同。
 * 多一处没登记的差异、或少一处登记了的差异，都让测试失败。测试不跑上游仓库，
 * 因此在没有 AstroZi checkout、没有 FA_ASTROZI_ROOT 的环境下同样成立。
 */

import { BRANCHES, STEMS, type BranchName, type StemName, STEM_YIN_YANG, BRANCH_YIN_YANG, ELEMENT_GENERATES, ELEMENT_CONTROLS, ELEMENT_IMAGERY } from "@iching/core";
import { describe, expect, test } from "vitest";
import { getKongWang } from "../algorithms/kong-wang.ts";

import * as relations from "./index.ts";

const ALL_BRANCHES = BRANCHES as readonly BranchName[];
const ALL_STEMS = STEMS as readonly StemName[];

type TableName =
  | "clash"
  | "harmony"
  | "sixCombinationElements"
  | "punishmentGroups"
  | "harm"
  | "destruction"
  | "threeCombinations"
  | "threeGathering"
  | "lu"
  | "ku"
  | "stemCombination"
  | "stemClash"
  | "branchRelationsAbsolute"
  | "supplementalAbsolute"
  | "hiddenHarmonyBranchPairs"
  | "stemRelationsHarmony"
  | "yangRen";

/** `null` = 上游没有这张表 / 本仓没有这张表。 */
type Table = Record<string, unknown> | null;

const UPSTREAM_TABLES: Record<TableName, Table> = {
  // chart/branchRelations.ts:28-41 CLASH_PAIRS
  clash: {
    子: "午",
    午: "子",
    丑: "未",
    未: "丑",
    寅: "申",
    申: "寅",
    卯: "酉",
    酉: "卯",
    辰: "戌",
    戌: "辰",
    巳: "亥",
    亥: "巳",
  },
  // chart/branchRelations.ts:47-60 HARMONY_PAIRS
  harmony: {
    子: "丑",
    丑: "子",
    寅: "亥",
    亥: "寅",
    卯: "戌",
    戌: "卯",
    辰: "酉",
    酉: "辰",
    巳: "申",
    申: "巳",
    午: "未",
    未: "午",
  },
  // chart/branchRelations.ts:66-79 SIX_COMBINATION_ELEMENTS
  sixCombinationElements: {
    子丑: "土",
    丑子: "土",
    寅亥: "木",
    亥寅: "木",
    卯戌: "火",
    戌卯: "火",
    辰酉: "金",
    酉辰: "金",
    巳申: "水",
    申巳: "水",
    午未: "火",
    未午: "火",
  },
  // chart/branchRelations.ts:85-98 PUNISHMENT_GROUPS
  punishmentGroups: {
    子: ["卯"],
    卯: ["子"],
    寅: ["巳", "申"],
    巳: ["寅", "申"],
    申: ["寅", "巳"],
    丑: ["戌", "未"],
    戌: ["丑", "未"],
    未: ["丑", "戌"],
    辰: ["辰"],
    午: ["午"],
    酉: ["酉"],
    亥: ["亥"],
  },
  // chart/branchRelations.ts:104-117 HARM_PAIRS
  harm: {
    子: "未",
    未: "子",
    丑: "午",
    午: "丑",
    寅: "巳",
    巳: "寅",
    卯: "辰",
    辰: "卯",
    申: "亥",
    亥: "申",
    酉: "戌",
    戌: "酉",
  },
  // chart/branchRelations.ts:402-415 DESTRUCTION_PAIRS
  destruction: {
    子: "酉",
    酉: "子",
    午: "卯",
    卯: "午",
    巳: "申",
    申: "巳",
    寅: "亥",
    亥: "寅",
    辰: "丑",
    丑: "辰",
    戌: "未",
    未: "戌",
  },
  // chart/branchRelations.ts:315-320 THREE_COMBINATIONS
  threeCombinations: {
    水: ["申", "子", "辰"],
    木: ["亥", "卯", "未"],
    火: ["寅", "午", "戌"],
    金: ["巳", "酉", "丑"],
  },
  // chart/branchRelations.ts:454-462 THREE_GATHERING
  threeGathering: {
    东木: ["寅", "卯", "辰"],
    南火: ["巳", "午", "未"],
    西金: ["申", "酉", "戌"],
    北水: ["亥", "子", "丑"],
  },
  // chart/branchRelations.ts:519-530 LU_TABLE
  lu: {
    甲: "寅",
    乙: "卯",
    丙: "巳",
    丁: "午",
    戊: "巳",
    己: "午",
    庚: "申",
    辛: "酉",
    壬: "亥",
    癸: "子",
  },
  // chart/branchRelations.ts:566-572 KU_TABLE
  ku: { 木: "未", 火: "戌", 金: "丑", 水: "辰", 土: "辰" },
  // chart/branchRelations.ts:815-826 STEM_COMBINATION_PAIRS
  stemCombination: {
    甲: { partner: "己", result: "土" },
    己: { partner: "甲", result: "土" },
    乙: { partner: "庚", result: "金" },
    庚: { partner: "乙", result: "金" },
    丙: { partner: "辛", result: "水" },
    辛: { partner: "丙", result: "水" },
    丁: { partner: "壬", result: "木" },
    壬: { partner: "丁", result: "木" },
    戊: { partner: "癸", result: "火" },
    癸: { partner: "戊", result: "火" },
  },
  // chart/stemRelations.ts:81-97 STEM_CLASH_MAP
  stemClash: {
    庚: ["甲", "乙"],
    辛: ["甲", "乙"],
    甲: ["戊", "己"],
    乙: ["戊", "己"],
    戊: ["壬", "癸"],
    己: ["壬", "癸"],
    壬: ["丙", "丁"],
    癸: ["丙", "丁"],
    丙: ["庚", "辛"],
    丁: ["庚", "辛"],
  },
  // chart/branchRelations.ts:123-132 ABSOLUTE_PAIRS（对称 4 对）
  branchRelationsAbsolute: {
    寅: "酉",
    酉: "寅",
    卯: "申",
    申: "卯",
    巳: "子",
    子: "巳",
    午: "亥",
    亥: "午",
  },
  // chart/supplementalBranchRelations.ts:3-16 ABSOLUTE_PAIRS（有向 12 条）
  supplementalAbsolute: {
    子: ["巳"],
    卯: ["申"],
    午: ["亥"],
    酉: ["寅"],
    戌: ["卯"],
    丑: ["午"],
    辰: ["酉"],
    未: ["子"],
    亥: ["卯"],
    寅: ["午"],
    巳: ["酉"],
    申: ["子"],
  },
  // chart/supplementalBranchRelations.ts:18-31 HIDDEN_HARMONY_PAIRS（缺子戌）
  hiddenHarmonyBranchPairs: { 丑: "寅", 寅: "丑", 卯: "申", 申: "卯", 午: "亥", 亥: "午" },
  // chart/stemRelations.ts:30-41 STEM_HARMONY_PAIRS（与 STEM_COMBINATION_PAIRS 同数据）
  stemRelationsHarmony: {
    甲: { partner: "己", element: "土" },
    己: { partner: "甲", element: "土" },
    乙: { partner: "庚", element: "金" },
    庚: { partner: "乙", element: "金" },
    丙: { partner: "辛", element: "水" },
    辛: { partner: "丙", element: "水" },
    丁: { partner: "壬", element: "木" },
    壬: { partner: "丁", element: "木" },
    戊: { partner: "癸", element: "火" },
    癸: { partner: "戊", element: "火" },
  },
  // 上游 chart/ 没有羊刃表
  yangRen: null,
};

/** 用公开查询接口把本仓的表反读出来，避免测试依赖模块私有常量。 */
function localTables(): Record<TableName, Table> {
  const branchPairs = (get: (branch: BranchName) => BranchName | null): Record<string, unknown> => {
    const table: Record<string, unknown> = {};
    for (const branch of ALL_BRANCHES) {
      const target = get(branch);
      if (target !== null) table[branch] = target;
    }
    return table;
  };

  const sixCombinationElements: Record<string, unknown> = {};
  for (const a of ALL_BRANCHES) {
    for (const b of ALL_BRANCHES) {
      const element = relations.isSixCombination(a, b);
      if (element !== null) sixCombinationElements[`${a}${b}`] = element;
    }
  }

  const punishmentGroups: Record<string, unknown> = {};
  for (const branch of ALL_BRANCHES) punishmentGroups[branch] = relations.getBranchPunishments(branch);

  const threeCombinations: Record<string, unknown> = {};
  for (const branch of ALL_BRANCHES) {
    const combo = relations.getBranchThreeCombination(branch);
    if (combo) threeCombinations[combo.element] = combo.members;
  }

  const threeGathering: Record<string, unknown> = {};
  for (const branch of ALL_BRANCHES) {
    const gathering = relations.getBranchThreeGathering(branch);
    if (gathering) threeGathering[`${gathering.direction}${gathering.element}`] = gathering.members;
  }

  const lu: Record<string, unknown> = {};
  const stemCombination: Record<string, unknown> = {};
  const stemClash: Record<string, unknown> = {};
  const yangRen: Record<string, unknown> = {};
  for (const stem of ALL_STEMS) {
    lu[stem] = relations.getLuPosition(stem);
    stemCombination[stem] = relations.getStemCombination(stem);
    stemClash[stem] = relations.getStemClashTargets(stem);
    const blade = relations.getYangRenPosition(stem);
    if (blade !== null) yangRen[stem] = blade;
  }

  const ku: Record<string, unknown> = {};
  for (const element of ["木", "火", "土", "金", "水"] as const) {
    const position = relations.getKuPosition(element);
    if (position !== null) ku[element] = position;
  }

  return {
    clash: branchPairs(relations.getBranchClash),
    harmony: branchPairs(relations.getBranchHarmony),
    sixCombinationElements,
    punishmentGroups,
    harm: branchPairs(relations.getBranchHarm),
    destruction: branchPairs((branch) => relations.getBranchDestruction(branch) ?? null),
    threeCombinations,
    threeGathering,
    lu,
    ku,
    stemCombination,
    stemClash,
    // 相绝取对称四组（作者 2026-12-03）；有向十二条不进 authority
    branchRelationsAbsolute: branchPairs(relations.getBranchAbsolute),
    supplementalAbsolute: null,
    hiddenHarmonyBranchPairs: branchPairs(relations.getBranchHiddenHarmony),
    // 五合表只留一份，stemRelations 的副本不再存在
    stemRelationsHarmony: null,
    yangRen,
  };
}

/** 每一处允许的差异，逐条写明理由与去向。没登记的差异一律视为回归。 */
const INTENTIONAL_DIFFERENCES: Record<string, { reason: string }> = {
  supplementalAbsolute: {
    reason:
      "相绝：上游 supplementalBranchRelations 的有向十二条（含戌卯、丑午、辰酉、未子等）没有书源；作者 2026-12-03 裁定取书第十章二的对称四组（author_guidance: AstroZi, 2026-12-03「同意。用四组双向互绝」），对称四组与上游 branchRelations 逐字相同，有向表不保留。",
  },
  ku: {
    reason:
      "土库：branchRelations 写辰、agent/factors/rating/core-helpers.ts:81 写戌，冲突；默认表只留 木未/火戌/金丑/水辰，土记 contested，getKuPosition('土') 返回 null。",
  },
  hiddenHarmonyBranchPairs: {
    reason:
      "支对支暗合：两向差异。作者裁定（author_guidance: AstroZi, 2026-09-20）暗合只认两支本气天干相合 ⇒ 本仓比上游多子戌（子癸戌戊＝戊癸合；书《命稿精要》导出件行 945 的暗合表漏列，书自己在行 3412/3591/3688/3868/4121/4170 六处用它立论），也不再像 0.57.0 之前那样按书行 945 多一个子巳（子癸巳丙本气不合；行 1084 用的是巳中戊土这个中气藏干，行 1046 的「四绝均含暗合」一并被覆盖）。本仓表＝寅丑/午亥/卯申/子戌。",
  },
  stemRelationsHarmony: {
    reason:
      "天干五合：上游在 stemRelations.STEM_HARMONY_PAIRS 与 branchRelations.STEM_COMBINATION_PAIRS 各存一份同数据副本；本仓只保留后者一张表。",
  },
  yangRen: {
    reason: "羊刃：上游 chart/ 无此表，本仓新增 甲卯/丙午/戊午/庚酉/壬子（《命稿精要》第十三章四）。",
  },
  sixCombinationElements: {
    reason:
      "六合化神：上游午未记火，书《命稿精要》做局总论明写「午未合土：午生未土火势愈旺；合成燥土」（导出件第 1068 行；另见第 814 行「合土生火」），同段其余五组逐条吻合。本仓按书改 午未/未午 → 土（作者授权修正 2026-09-17）。作者补注（2026-09-17）：午未有一说是合火，也有可能是与子丑的湿土对应为燥土；燥土读法与书例「合成燥土」相合，按土登记，合火异说未废待终裁。",
  },
};

/** 只排序对象键，不动数组顺序（刑组、三合成员的顺序本身有意义）。 */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    return entries.map(([key, entryValue]) => [key, canonical(entryValue)]);
  }
  return value;
}

function differs(a: Table, b: Table): boolean {
  return JSON.stringify(canonical(a)) !== JSON.stringify(canonical(b));
}

describe("关系表 vs 上游逐项 diff", () => {
  const local = localTables();
  const upstream = UPSTREAM_TABLES;
  const tableNames = Object.keys(upstream) as TableName[];

  test("差异集合恰好等于登记的差异集合（多一处、少一处都失败）", () => {
    const observed = tableNames.filter((name) => differs(local[name], upstream[name])).sort();
    expect(observed).toEqual((Object.keys(INTENTIONAL_DIFFERENCES) as TableName[]).sort());
  });

  test("未登记差异的表与上游逐字相同", () => {
    for (const name of tableNames) {
      if (name in INTENTIONAL_DIFFERENCES) continue;
      expect({ [name]: canonical(local[name]) }).toEqual({ [name]: canonical(upstream[name]) });
    }
  });

  test("每条登记的差异都写了理由", () => {
    for (const [name, difference] of Object.entries(INTENTIONAL_DIFFERENCES)) {
      expect(tableNames).toContain(name as TableName);
      expect(difference.reason.length).toBeGreaterThan(20);
    }
  });

  test("相绝：对称四组与上游 branchRelations 逐字相同，有向十二条不进 authority", () => {
    expect(local.branchRelationsAbsolute).toEqual(upstream.branchRelationsAbsolute);
    expect(local.supplementalAbsolute).toBeNull();
  });

  test("土库：默认表少的正是上游的那一行，且该行进了 contested", () => {
    const upstreamKu = upstream.ku as Record<string, string>;
    const localKu = local.ku as Record<string, string>;
    const missing = Object.keys(upstreamKu).filter((key) => !(key in localKu));
    expect(missing).toEqual(["土"]);
    expect(relations.EARTH_STORAGE_CONTEST.variants.map((v) => v.claim)).toEqual([
      { 土: "辰" },
      { 土: "戌" },
    ]);
  });

  test("支对支暗合：本仓只比上游多子戌一对，上游三对逐字相同", () => {
    const upstreamHidden = upstream.hiddenHarmonyBranchPairs as Record<string, string>;
    const localHidden = local.hiddenHarmonyBranchPairs as Record<string, string>;
    const added = Object.keys(localHidden).filter((key) => !(key in upstreamHidden));
    const removed = Object.keys(upstreamHidden).filter((key) => !(key in localHidden));
    expect(added.sort()).toEqual(["子", "戌"]);
    expect(removed).toEqual([]);
    for (const key of Object.keys(upstreamHidden)) {
      expect(localHidden[key]).toBe(upstreamHidden[key] as string);
    }
  });

  test("支对支暗合：子巳既不在上游也不在本仓（作者裁定覆盖书行 945/1084/1046）", () => {
    const upstreamHidden = upstream.hiddenHarmonyBranchPairs as Record<string, string>;
    const localHidden = local.hiddenHarmonyBranchPairs as Record<string, string>;
    expect(upstreamHidden["巳"]).toBeUndefined();
    expect(localHidden["巳"]).toBeUndefined();
    expect(localHidden["子"]).toBe("戌");
  });

  test("天干五合：留下的那份与上游两份副本都逐字相同", () => {
    const localCombination = local.stemCombination as Record<
      string,
      { partner: string; result: string }
    >;
    const upstreamHarmony = upstream.stemRelationsHarmony as Record<
      string,
      { partner: string; element: string }
    >;
    for (const stem of ALL_STEMS) {
      expect(localCombination[stem]?.partner).toBe(upstreamHarmony[stem]?.partner as string);
      expect(localCombination[stem]?.result).toBe(upstreamHarmony[stem]?.element as string);
    }
  });

  test("patterns/combinations.ts 的 ER_XING 伪刑对从未进入本仓", () => {
    // 上游 patterns/ 整体排除；这里守住它带来的 辰午 / 酉丑 不会从别处漏进刑表。
    const punishments = local.punishmentGroups as Record<string, string[]>;
    expect(punishments["辰"]).toEqual(["辰"]);
    expect(punishments["午"]).toEqual(["午"]);
    expect(punishments["酉"]).toEqual(["酉"]);
    expect(punishments["丑"]).toEqual(["戌", "未"]);
  });
});

// ============================================================
// 事实表层 (`../tables/`) vs 上游
// ============================================================
//
// 关系表与上游的契约在上面；事实表是 Phase 3 新增的一层，契约稍宽但同样封闭：
// 每张表要么指名一个上游对应物并逐字相同，要么声明 `no_upstream` 并给理由。
// 少声明一张、或声明了上游对应物却对不上，都让测试失败。

import * as tables from "../tables/index.ts";
import { CORE_FACT_TABLE_SOURCES } from "../tables/index.ts";

/** 上游对应物的逐字抄录。`no_upstream` 的表在这里是 `null`。 */
const FACT_TABLE_UPSTREAM: Record<string, Table> = {
  // 上游没有四冲表
  stemFourClash: null,
  // chart/constants.ts:447-448 YANG_STEMS / YIN_STEMS + :480-481 YANG_BRANCHES / YIN_BRANCHES
  yinYang: {
    stems: {
      甲: "阳", 乙: "阴", 丙: "阳", 丁: "阴", 戊: "阳",
      己: "阴", 庚: "阳", 辛: "阴", 壬: "阳", 癸: "阴",
    },
    branches: {
      子: "阳", 丑: "阴", 寅: "阳", 卯: "阴", 辰: "阳", 巳: "阴",
      午: "阳", 未: "阴", 申: "阳", 酉: "阴", 戌: "阳", 亥: "阴",
    },
  },
  // chart/constants.ts:485-501 ELEMENT_GENERATION / ELEMENT_RESTRICTION
  fiveElementCycle: {
    generates: { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" },
    controls: { 木: "土", 火: "金", 土: "水", 金: "木", 水: "火" },
  },
  // 上游 factor-adapter.ts 的喜用方位表没有出处、口径不同，不算对应物
  elementImagery: null,
  // 上游没有反生反克表
  fiveElementReverse: null,
  // 上游没有旺相休囚死表
  monthStrength: null,
  // 抽取进本仓的 chart/ 闭包里没有地支三分类表
  branchClass: null,
  branchHarmInjury: null,
  // algorithms/shensha.ts:571-583 @ c3453f7352d7925eba09965d1301586cec8d5bf8
  kongWang: {
    甲子旬: ["戌", "亥"], 甲戌旬: ["申", "酉"], 甲申旬: ["午", "未"],
    甲午旬: ["辰", "巳"], 甲辰旬: ["寅", "卯"], 甲寅旬: ["子", "丑"],
  },
};

function localFactTables(): Record<string, Table> {
  return {
    stemFourClash: { ...tables.STEM_FOUR_CLASH_PAIRS },
    yinYang: { stems: { ...STEM_YIN_YANG }, branches: { ...BRANCH_YIN_YANG } },
    fiveElementCycle: {
      generates: { ...ELEMENT_GENERATES },
      controls: { ...ELEMENT_CONTROLS },
    },
    elementImagery: Object.fromEntries(
      Object.entries(ELEMENT_IMAGERY).map(([element, row]) => [element, [row.direction, row.season, row.occupations.join("、")]]),
    ),
    fiveElementReverse: {
      entries: tables.REVERSE_CYCLE_ENTRIES.map((entry) => [
        entry.kind,
        entry.subject,
        entry.excess,
        entry.label,
      ]),
    },
    monthStrength: {
      木: tables.monthStrengthStates("木"),
      火: tables.monthStrengthStates("火"),
      土: tables.monthStrengthStates("土"),
      金: tables.monthStrengthStates("金"),
      水: tables.monthStrengthStates("水"),
    },
    branchClass: { ...tables.BRANCH_CLASS_TABLE },
    branchHarmInjury: { entries: tables.BRANCH_HARM_INJURIES.map(row => [row.source,row.target,row.injuredStem]) },
    kongWang: Object.fromEntries((["子", "戌", "申", "午", "辰", "寅"] as const)
      .map((branch) => [`甲${branch}旬`, [...getKongWang("甲", branch)]])),
  };
}

describe("事实表 vs 上游：每张表都声明上游对应物或 no_upstream", () => {
  const local = localFactTables();
  const names = Object.keys(CORE_FACT_TABLE_SOURCES);

  test("出处清单、上游清单与本地投影三者覆盖同一组表", () => {
    expect(names.sort()).toEqual(Object.keys(FACT_TABLE_UPSTREAM).sort());
    expect(names.sort()).toEqual(Object.keys(local).sort());
  });

  test("声明 no_upstream 的表，上游抄录必须为空，且理由写足", () => {
    for (const name of names) {
      const upstream = CORE_FACT_TABLE_SOURCES[name]!.upstream;
      if (upstream.kind !== "no_upstream") continue;
      expect({ name, upstream: FACT_TABLE_UPSTREAM[name] }).toEqual({ name, upstream: null });
      expect(upstream.reason.length).toBeGreaterThan(20);
    }
  });

  test("声明了上游对应物的表，与上游抄录逐字相同", () => {
    for (const name of names) {
      const upstream = CORE_FACT_TABLE_SOURCES[name]!.upstream;
      if (upstream.kind !== "counterpart") continue;
      expect(FACT_TABLE_UPSTREAM[name]).not.toBeNull();
      expect({ [name]: canonical(local[name]!) }).toEqual({
        [name]: canonical(FACT_TABLE_UPSTREAM[name]!),
      });
    }
  });

  test("四冲与上游的五行相克方向表不是同一张：戊己在相克表里有条目，在四冲表里没有", () => {
    expect(relations.getStemClashTargets("戊")).toEqual(["壬", "癸"]);
    expect(tables.getStemFourClash("戊")).toBeNull();
    // 甲庚同时在两张表里，但方向语义不同：相克有向，四冲对称。
    expect(relations.isStemClash("庚", "甲")).toBe(true);
    expect(relations.isStemClash("甲", "庚")).toBe(false);
    expect(tables.isStemFourClash("甲", "庚")).toBe(true);
    expect(tables.isStemFourClash("庚", "甲")).toBe(true);
  });

  test("事实表不与 contested 重叠：土库仍然只在 contested 里，没有从新表漏进来", () => {
    expect(tables.BRANCH_CLASS_MEMBERS.四库).toEqual(["辰", "戌", "丑", "未"]);
    expect(relations.getKuPosition("土")).toBeNull();
    expect(relations.CONTESTED_STORAGE_ELEMENTS).toEqual(["土"]);
  });
});
