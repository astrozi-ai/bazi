/**
 * 干支作用三层：原局（一盘一份）、大运（随所选年的大运）、流年（随所选年的大运与流年）。
 *
 * 自 AstroZi `packages/shared/src/domain/bazi/iching-paipan/interactions.ts` 与 `interaction-sections.ts` 合并改写
 * （地基方案阶段 2）。解说、教学引言、摘要句、层标题留在应用（AstroZi `interaction-explain.ts` 等），不进 view。
 * 流年层的流年柱一律取该公历年的干支（`yearGanZhiOf`）。
 */
import { yearGanZhiOf } from "@iching/core/calendar";
import type { ChartSnapshot } from "../snapshot/chart-snapshot.ts";
import { createInteractionPool, type InteractionPoolBuilder } from "./interaction-pool.ts";
import { type InteractionColumn, originalItems, overlayItems } from "./interaction-rules.ts";
import {
  type BaziPaipanGanZhi,
  type BaziPaipanInteractionLayerRef,
  type BaziPaipanInteractions,
  type BaziPaipanNatalKey,
  PAIPAN_PLACEHOLDER,
} from "./types.ts";
import { BaziPaipanViewError, requireCalendarYear } from "./validate.ts";

const NATAL_KEYS: readonly BaziPaipanNatalKey[] = ["year", "month", "day", "hour"];

/** 一个可选年份的干支作用输入：年份和它的大运（起运前为 null）。 */
export interface YearInteractionInput {
  year: number;
  dayun: BaziPaipanGanZhi | null;
}

export function dayunInteractionKeyOf(dayun: BaziPaipanGanZhi | null): string {
  return dayun === null ? PAIPAN_PLACEHOLDER : `${dayun.stem}${dayun.branch}`;
}

export function interactionKeyOf(year: number, dayun: BaziPaipanGanZhi | null): string {
  const liunian = yearGanZhiOf(requireCalendarYear(year, "year"));
  return `${dayunInteractionKeyOf(dayun)}/${liunian.stem}${liunian.branch}`;
}

function natalColumns(snapshot: ChartSnapshot): InteractionColumn[] {
  return NATAL_KEYS.map((key) => {
    const pillar = snapshot.pillars.find((candidate) => candidate.pillar === key);
    if (pillar === undefined) throw new BaziPaipanViewError(`ChartSnapshot is missing the ${key} pillar`);
    return { id: key, stem: pillar.stem.stem, branch: pillar.branch.branch };
  });
}

function dayunLayer(pool: InteractionPoolBuilder, natal: InteractionColumn[], dayun: BaziPaipanGanZhi | null) {
  if (dayun === null) return pool.layer("dayun_activation", natal, []);
  const column: InteractionColumn = { id: "dayun", ...dayun };
  return pool.layer("dayun_activation", [column, ...natal], overlayItems(column, natal));
}

function liunianLayer(pool: InteractionPoolBuilder, natal: InteractionColumn[], input: YearInteractionInput) {
  const base = input.dayun === null ? natal : [{ id: "dayun" as const, ...input.dayun }, ...natal];
  const column: InteractionColumn = { id: "liunian", ...yearGanZhiOf(input.year) };
  return pool.layer("liunian_trigger", [column, ...base], overlayItems(column, base));
}

/** 每个可选年份的三层干支作用，按键存一次。 */
export function buildInteractions(snapshot: ChartSnapshot, years: readonly YearInteractionInput[]): BaziPaipanInteractions {
  const pool = createInteractionPool();
  const natal = natalColumns(snapshot);
  const original = pool.layer("original_chart", natal, originalItems(natal));
  const dayun: Record<string, BaziPaipanInteractionLayerRef> = {};
  const liunian: Record<string, BaziPaipanInteractionLayerRef> = {};
  for (const input of years) {
    dayun[dayunInteractionKeyOf(input.dayun)] ??= dayunLayer(pool, natal, input.dayun);
    liunian[interactionKeyOf(input.year, input.dayun)] ??= liunianLayer(pool, natal, input);
  }
  return { pool: pool.pool, original, dayun, liunian };
}
