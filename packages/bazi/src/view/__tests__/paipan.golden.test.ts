/**
 * 7 × 13 排盘表逐格：主表、起运、神煞、干支作用和大运 / 流年 / 流月行，取出生年、第一步大运起年、参考年和最后一个可选年。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/__tests__/paipan.golden.test.ts` 改写（地基方案阶段 2）：golden 由本包
 * 重新生成（`./paipan-golden.ts --write`），不再拿旧 golden 当准绳。
 */
import { describe, expect, it } from "bun:test";
import golden from "./fixtures/paipan.golden.json";
import { buildGolden } from "./paipan-golden.ts";
import { buildBaziPaipanView } from "../build-view.ts";
import { selectBaziPaipanYear } from "../select.ts";
import { chartOf, birth } from "./helpers.ts";

describe("Given the three synthetic births When the 排盘 view is rebuilt", () => {
  it("Then every sampled cell equals the checked-in golden", async () => {
    expect(JSON.parse(JSON.stringify(await buildGolden()))).toEqual(golden);
  });
});

describe("Given a built view When a year outside the range is selected", () => {
  it("Then the lookup fails closed on both ends", async () => {
    const view = buildBaziPaipanView(await chartOf(birth(2000, 1, 1, 12, 0, "male")), {
      referenceYear: 2026,
      referenceMonth: 11,
    });
    expect(() => selectBaziPaipanYear(view, view.yearRange.to + 1)).toThrow(/outside/);
    expect(() => selectBaziPaipanYear(view, view.yearRange.from - 1)).toThrow(/outside/);
  });
});
