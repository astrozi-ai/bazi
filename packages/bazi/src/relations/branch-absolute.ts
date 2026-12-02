/**
 * 地支相绝（四绝）：寅酉、卯申、午亥、子巳，双向互绝。
 *
 * 书《八字命稿精要》第十章二「地支相绝」（导出件第 1038–1046 行）只列这四组，并写明「双向互绝」。
 * 作者 2026-12-03 裁定以它为默认（author_guidance: AstroZi, 2026-12-03「同意。用四组双向互绝」），
 * 取代此前登记在 `./contested.ts` 的两份互斥来源。上游另一份「有向十二条」
 * （AstroZi supplementalBranchRelations.ts，含戌卯、丑午、辰酉、未子等）没有书源，不再保留。
 *
 * 本表只回答「这一对是不是相绝」。绝的伤档、按柱距怎么降、与暗合同对时怎么并存，
 * 是 school 层的规则，不在这里。
 */
import { type BranchName, tableSourceRef, type TableSourceRef } from "@iching/core";

export const BRANCH_ABSOLUTE_SOURCE: TableSourceRef = tableSourceRef(
  "第十章二 地支相绝（导出件第 1038–1046 行）",
  "地支相绝只有寅酉、卯申、午亥、子巳四组，双向互绝；作者 2026-12-03 裁定以此为默认（author_guidance: AstroZi, 2026-12-03「同意。用四组双向互绝」）。",
  {
    kind: "counterpart",
    symbol: "packages/bazi-core/src/chart/branchRelations.ts#ABSOLUTE_PAIRS",
    note: "与上游对称四对逐字相同；上游 supplementalBranchRelations.ts 的有向十二条无书源，不取。AstroZi 仅是实现血缘，不是原书出处。",
  },
);

/** 四绝，对称。不在表内的地支（辰戌丑未）查询返回 null。 */
const BRANCH_ABSOLUTE_PAIRS: Readonly<Partial<Record<BranchName, BranchName>>> = {
  寅: "酉",
  酉: "寅",
  卯: "申",
  申: "卯",
  午: "亥",
  亥: "午",
  子: "巳",
  巳: "子",
};

/** 该地支的相绝对象；辰戌丑未返回 null。 */
export function getBranchAbsolute(branch: BranchName): BranchName | null {
  return BRANCH_ABSOLUTE_PAIRS[branch] ?? null;
}

/** 两个地支是否相绝。对称。 */
export function isBranchAbsolute(left: BranchName, right: BranchName): boolean {
  return BRANCH_ABSOLUTE_PAIRS[left] === right;
}
