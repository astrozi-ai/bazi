/**
 * @iching/bazi — research-layer chart facts (L0) and relation tables (L1).
 *
 * Owns the extracted排盘事实层, the single relation authority, and the
 * ChartSnapshot projection. Must never import `@fa/kernel` (was `@fa/bazi-engine`) or any
 * `@fa/school-*` package; `scripts/check-engine-boundaries.ts` enforces that
 * direction. Upstream lineage for every extracted file lives in
 * `engine/upstream-manifest.json`.
 */
export const BAZI_CORE_PACKAGE = "@iching/bazi" as const;

export type {
  TenGodSimplified,
  TenGodType,
} from "./core-types.ts";

export * from "./chart/index.ts";
export * as relations from "./relations/index.ts";
export * as tables from "./tables/index.ts";
export { getKongWang } from "./algorithms/kong-wang.ts";
export * from "./snapshot/chart-snapshot.ts";
export {
  buildRuntimeCurrentAsOfContext,
  calculateFullAgeAt,
  calculateNominalAgeInYear,
  deterministicAsOfContextForBirthYear,
  normalizeBaziAsOfContext,
  resolveBaziAsOfContext,
  resolveRuntimeCurrentBaziAsOfContext,
} from "./time-context.ts";
export type { BaziAsOfContext, BaziAsOfSource } from "./time-context.ts";
