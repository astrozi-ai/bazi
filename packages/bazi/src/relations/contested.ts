/**
 * ============================================================
 * 争议关系成员 (Contested Relation Members)
 * ============================================================
 * @module relations/contested
 *
 * 这里只登记**来源之间互相矛盾**的关系成员，逐条记来源出处。
 *
 * 本模块刻意 **不导出任何默认取值**：没有默认表、没有"多数实现"兜底、没有
 * 合并函数。争议成员一旦有了默认值，就会以事实的身份进入求值层；裁定属于
 * school 节点（L4），不属于 core（L0/L1）。
 *
 * 上游 = AstroZi `packages/bazi-core/` @ b2d482e6048234c9f7c70619ce795516f1a75ef1，
 * 行号按该 commit 的文件内容。
 *
 * 相绝曾在这里登记两份互斥来源；作者 2026-12-03 裁定取书中的对称四组，
 * 它已移到 `./branch-absolute.ts` 成为默认表，有向十二条无书源，不再保留。
 */

import { type BranchName, type ElementName } from "@iching/core";


/** 一条来源变体：它主张什么，出处在哪。 */
export interface ContestedVariant<T> {
  /** 变体标识，仅用于人读与测试引用。 */
  readonly id: string;
  /** 出处：上游仓库内的 `path:line`（或 line 区间）。 */
  readonly provenance: string;
  /** 该来源主张的数据。 */
  readonly claim: T;
  /** 一句话说明这条来源在主张什么。 */
  readonly note: string;
}

/** 一个争议项：同一关系概念上的多个互斥来源。 */
export interface ContestedRelation<T> {
  /** 关系名（中文，与文献用词一致）。 */
  readonly relation: string;
  /** 争议点一句话。 */
  readonly question: string;
  /** 互斥的来源变体，至少两条。 */
  readonly variants: ReadonlyArray<ContestedVariant<T>>;
}

/**
 * 土库：辰 vs 戌。
 *
 * 其余四行（木未、火戌、金丑、水辰）两处来源一致，已进入
 * `./branch-relations.ts` 的 `KU_TABLE`；只有土库两处冲突，故土在默认表中缺位。
 */
export const EARTH_STORAGE_CONTEST: ContestedRelation<Readonly<Record<"土", BranchName>>> = {
  relation: "土库",
  question: "土的墓库在辰还是在戌？",
  variants: [
    {
      id: "earth-storage-chen",
      provenance: "packages/bazi-core/src/chart/branchRelations.ts:571",
      note: "`KU_TABLE` 写作水土同库于辰。",
      claim: { 土: "辰" },
    },
    {
      id: "earth-storage-xu",
      provenance: "packages/bazi-core/src/agent/factors/rating/core-helpers.ts:81",
      note: "`ELEMENT_TOMBS` 写作土库在戌（与火库同支）。",
      claim: { 土: "戌" },
    },
  ],
};

/** 本模块登记的全部争议项。只读清单，不是可查询的关系表。 */
export const CONTESTED_RELATIONS = [EARTH_STORAGE_CONTEST] as const;

/** 默认表中刻意缺位的五行库位（因争议而缺，不是因遗漏）。 */
export const CONTESTED_STORAGE_ELEMENTS: readonly ElementName[] = ["土"];
