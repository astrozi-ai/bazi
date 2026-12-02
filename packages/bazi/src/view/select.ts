/**
 * 选中一年：只查表，不调引擎。越界即抛错。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/select.ts` 与 AstroZi `packages/shared/src/domain/bazi/paipan/select.ts`
 * 合并（地基方案阶段 2）。默认选中年、分页、流年窗口、大运行状态机都是应用的事，不在这里。
 */
import { BAZI_PAIPAN_EMPTY_COLUMN } from "./pillar-column.ts";
import type {
  BaziPaipanDayunRef,
  BaziPaipanInteractionLayerRef,
  BaziPaipanInteractionLevel,
  BaziPaipanInteractionPool,
  BaziPaipanInteractions,
  BaziPaipanPillarColumn,
  BaziPaipanResolvedLayer,
  BaziPaipanSelection,
  BaziPaipanSummaryGroup,
  BaziPaipanTable,
  BaziPaipanView,
  BaziPaipanYear,
} from "./types.ts";
import { BaziPaipanViewError } from "./validate.ts";

function yearEntry(view: BaziPaipanView, year: number): BaziPaipanYear {
  const entry = view.years[year - view.yearRange.from];
  if (entry === undefined || entry.year !== year) {
    throw new BaziPaipanViewError(`year ${year} is outside ${view.yearRange.from}..${view.yearRange.to}`);
  }
  return entry;
}

function dayunColumn(table: BaziPaipanTable, ref: BaziPaipanDayunRef): BaziPaipanPillarColumn {
  if (ref.kind === "none") return { ...BAZI_PAIPAN_EMPTY_COLUMN, hiddenStems: [] };
  const column = table.dayunColumns[ref.index];
  if (column === undefined) throw new BaziPaipanViewError(`no 大运 column #${ref.index}`);
  return column;
}

function pooled<T>(values: readonly T[], index: number, what: string): T {
  const value = values[index];
  if (value === undefined) throw new BaziPaipanViewError(`dangling 干支作用 ${what} #${index}`);
  return value;
}

function resolveLayer(pool: BaziPaipanInteractionPool, ref: BaziPaipanInteractionLayerRef): BaziPaipanResolvedLayer {
  return {
    key: ref.key,
    nodes: ref.nodes.map((index) => pooled(pool.nodes, index, "node")),
    items: ref.items.map((index) => pooled(pool.items, index, "item")),
  };
}

function idsAt(layer: BaziPaipanResolvedLayer, level?: BaziPaipanInteractionLevel): string[] {
  return layer.items.filter((item) => level === undefined || item.relationLevel === level).map((item) => item.id);
}

/** 摘要分组：原局按天干、地支、整柱分，大运、流年各一组。只是按层与关系层级分条目 id。 */
function summaryGroups([original, dayun, liunian]: BaziPaipanResolvedLayer[]): BaziPaipanSummaryGroup[] {
  if (original === undefined || dayun === undefined || liunian === undefined) {
    throw new BaziPaipanViewError("干支作用 needs three layers");
  }
  return [
    { key: "original_stems", layer: original.key, itemIds: idsAt(original, "heavenly_stem") },
    { key: "original_branches", layer: original.key, itemIds: idsAt(original, "earthly_branch") },
    { key: "original_pillars", layer: original.key, itemIds: idsAt(original, "same_pillar_hidden") },
    { key: "dayun_trigger", layer: dayun.key, itemIds: idsAt(dayun) },
    { key: "liunian_trigger", layer: liunian.key, itemIds: idsAt(liunian) },
  ];
}

function selectInteractions(interactions: BaziPaipanInteractions, entry: BaziPaipanYear) {
  const dayun = interactions.dayun[entry.dayunInteractionKey];
  const liunian = interactions.liunian[entry.interactionKey];
  if (dayun === undefined || liunian === undefined) {
    throw new BaziPaipanViewError(`no 干支作用 for ${entry.interactionKey}`);
  }
  const layers = [interactions.original, dayun, liunian].map((ref) => resolveLayer(interactions.pool, ref));
  return { layers, summaryGroups: summaryGroups(layers) };
}

/** 选中 `year` 时排盘页要显示的一切；只查表，`year` 不在 `yearRange` 里即抛错。 */
export function selectBaziPaipanYear(view: BaziPaipanView, year: number): BaziPaipanSelection {
  const entry = yearEntry(view, year);
  const { natal, natalShenSha, qiyun } = view.table;
  return {
    year: entry,
    columns: { liunian: entry.table.liunian, dayun: dayunColumn(view.table, entry.table.dayun), ...natal },
    shenSha: { ...entry.table.shenSha, ...natalShenSha },
    qiyun,
    interactions: selectInteractions(view.interactions, entry),
  };
}
