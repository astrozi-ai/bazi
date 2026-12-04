/**
 * 主表的一列：主星、藏干、星运、旺衰、纳音。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/pillar-column.ts` 与 AstroZi
 * `packages/shared/src/domain/bazi/iching-paipan/pillar-column.ts` 合并（地基方案阶段 2）。
 * 不另立表：十神 `TEN_GOD_RELATIONSHIPS`（经快照或 `tenGodOf`）、藏干 `BRANCH_HIDDEN_STEMS`、纳音 `NAYIN_TABLE`、
 * 十二长生 `getLongevityState`、旺相休囚死 `tables.monthStrengthStates`（`MONTH_STRENGTH_SOURCE`，第二章五）。
 * 原局与大运各列的十神、藏干直接读 ChartSnapshot；流年列不在快照里，经同一张十神表现算。
 */
import { BRANCH_ELEMENTS, type BranchName, type ElementName, STEM_ELEMENTS, type StemName } from "@iching/core";
import { BRANCH_HIDDEN_STEMS, NAYIN_TABLE } from "../chart/constants.ts";
import { getLongevityState } from "../chart/longevityStates.ts";
import { type PillarSnapshot, tenGodOf } from "../snapshot/chart-snapshot.ts";
import { type MonthStrengthState, monthElementOf, monthStrengthStates } from "../tables/month-strength.ts";
import {
  type BaziPaipanGanZhi,
  type BaziPaipanHiddenStem,
  type BaziPaipanPillarColumn,
  PAIPAN_PLACEHOLDER,
} from "./types.ts";
import { BaziPaipanViewError } from "./validate.ts";

/** 一盘共用的列上下文：日主与原局月令的旺相休囚死。 */
export interface ColumnContext {
  dayMaster: StemName;
  strength: Readonly<Record<ElementName, MonthStrengthState>>;
}

export function columnContextOf(dayMaster: StemName, monthBranch: BranchName): ColumnContext {
  return { dayMaster, strength: monthStrengthStates(monthElementOf(monthBranch)) };
}

/** 起运前的大运列：每格占位。 */
export const BAZI_PAIPAN_EMPTY_COLUMN: Readonly<BaziPaipanPillarColumn> = Object.freeze({
  stem: PAIPAN_PLACEHOLDER,
  branch: PAIPAN_PLACEHOLDER,
  stemElement: null,
  branchElement: null,
  mainStar: PAIPAN_PLACEHOLDER,
  hiddenStems: [],
  lifeStage: PAIPAN_PLACEHOLDER,
  strength: PAIPAN_PLACEHOLDER,
  naYin: PAIPAN_PLACEHOLDER,
});

export function naYinOf(stem: StemName, branch: BranchName): string {
  const naYin = NAYIN_TABLE[`${stem}${branch}`];
  if (naYin === undefined) throw new BaziPaipanViewError(`NAYIN_TABLE has no entry for ${stem}${branch}`);
  return naYin;
}

interface ColumnCells {
  ganZhi: BaziPaipanGanZhi;
  mainStar: BaziPaipanPillarColumn["mainStar"];
  hiddenStems: BaziPaipanHiddenStem[];
}

function assembleColumn(context: ColumnContext, cells: ColumnCells): BaziPaipanPillarColumn {
  const { stem, branch } = cells.ganZhi;
  return {
    stem,
    branch,
    stemElement: STEM_ELEMENTS[stem],
    branchElement: BRANCH_ELEMENTS[branch],
    mainStar: cells.mainStar,
    hiddenStems: cells.hiddenStems,
    lifeStage: getLongevityState(context.dayMaster, branch),
    strength: context.strength[STEM_ELEMENTS[stem]],
    naYin: naYinOf(stem, branch),
  };
}

type SnapshotStem = PillarSnapshot["stem"];
type SnapshotBranch = PillarSnapshot["branch"];

/** 原局或大运一列：十神、藏干读快照；`mainStar` 只有日柱传「日主」。 */
export function columnOfSnapshot(
  context: ColumnContext,
  stem: SnapshotStem,
  branch: SnapshotBranch,
  mainStar: BaziPaipanPillarColumn["mainStar"] = stem.tenGod,
): BaziPaipanPillarColumn {
  return assembleColumn(context, {
    ganZhi: { stem: stem.stem, branch: branch.branch },
    mainStar,
    hiddenStems: branch.hiddenStems.map(({ stem: hidden, tenGod, element }) => ({ stem: hidden, tenGod, element })),
  });
}

/** 不在快照里的列（流年）：同一张十神表、藏干表现算。 */
export function columnOfGanZhi(context: ColumnContext, ganZhi: BaziPaipanGanZhi): BaziPaipanPillarColumn {
  const hiddenStems = BRANCH_HIDDEN_STEMS[ganZhi.branch].map(({ stem, element }) => ({
    stem,
    tenGod: tenGodOf(context.dayMaster, stem),
    element,
  }));
  return assembleColumn(context, { ganZhi, mainStar: tenGodOf(context.dayMaster, ganZhi.stem), hiddenStems });
}
