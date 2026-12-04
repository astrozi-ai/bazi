/**
 * 排盘 view golden 的生成器。输入沿用 astrozi-ai/bazi `packages/bazi/src/paipan/__tests__/fixtures/synthetic/paipan.golden.json`
 * 的三个合成时刻（不属于任何人），补上引擎要的显式偏移（固定 UTC+8）与换日、真太阳时档。
 *
 * 重新生成：`bun open/bazi/src/view/__tests__/paipan-golden.ts --write`（改了 view 的输出才需要，并在提交说明里写原因）。
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ChartCalculationInput } from "../../chart/types.ts";
import { buildBaziPaipanView } from "../build-view.ts";
import { selectBaziPaipanYear } from "../select.ts";
import type { BaziPaipanView, BuildBaziPaipanViewOptions } from "../types.ts";
import { birth, chartOf } from "./helpers.ts";

export const GOLDEN_PATH = resolve(import.meta.dirname, "fixtures", "paipan.golden.json");

const REFERENCE: BuildBaziPaipanViewOptions = { referenceYear: 2026, referenceMonth: 11 };

export const GOLDEN_CASES: readonly { label: string; input: ChartCalculationInput }[] = [
  { label: "示例甲", input: birth(2000, 1, 1, 12, 0, "male") },
  { label: "示例乙（闰四月）", input: birth(2001, 6, 15, 8, 30, "female") },
  { label: "立春前", input: birth(2004, 2, 4, 18, 56, "male") },
];

/** 出生年、第一步大运起年、参考年、最后一个可选年。 */
function sampledYears(view: BaziPaipanView): number[] {
  return [view.yearRange.from, view.fortune.firstDayunStartYear, REFERENCE.referenceYear, view.yearRange.to];
}

async function goldenCase({ label, input }: (typeof GOLDEN_CASES)[number]) {
  const view = buildBaziPaipanView(await chartOf(input), REFERENCE);
  return {
    label,
    input,
    options: REFERENCE,
    yearRange: view.yearRange,
    fortune: view.fortune,
    glyphs: view.glyphs,
    table: view.table,
    selections: sampledYears(view).map((year) => ({ year, selection: selectBaziPaipanYear(view, year) })),
  };
}

export async function buildGolden() {
  return {
    note: "合成输入（不属于任何人），时刻取自 astrozi-ai/bazi 旧排盘 golden，补上显式偏移。由 @iching/bazi/view 生成。",
    cases: await Promise.all(GOLDEN_CASES.map(goldenCase)),
  };
}

if (import.meta.main && process.argv.includes("--write")) {
  writeFileSync(GOLDEN_PATH, `${JSON.stringify(await buildGolden(), null, 1)}\n`);
}
