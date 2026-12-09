/**
 * 按年计算（`years` 选项，#651）：只算一段年份的 view，在那段里选任何一年都与整份 view 同一年的选中结果全等；
 * 不随年份变的部分整份照旧。干支作用池的下标随所算年份变，所以比的是 `selectBaziPaipanYear` 解析后的结果。
 */
import { describe, expect, it } from "vitest";
import type { ChartCalculationInput } from "../../chart/types.ts";
import { buildBaziPaipanView } from "../build-view.ts";
import { selectBaziPaipanYear } from "../select.ts";
import type { BaziPaipanView, BaziPaipanYearWindow } from "../types.ts";
import { birth, chartOf } from "./helpers.ts";
import { GOLDEN_CASES } from "./paipan-golden.ts";

const REFERENCE = { referenceYear: 2026, referenceMonth: 12 };

/** 节日表的最后一年（`open/core/src/calendar/month-term-days.ts` 的 `MONTH_TERM_DAYS_LAST_YEAR`）。 */
const MONTH_TERM_TABLE_LAST_YEAR = 2240;

const FIRST_BIRTH = birth(2000, 1, 1, 12, 0, "male");

const BIRTHS: readonly ChartCalculationInput[] = [
	...GOLDEN_CASES.map(({ input }) => input),
	birth(1950, 3, 21, 4, 10, "female"),
	birth(1987, 11, 7, 23, 30, "male"),
	birth(2100, 12, 31, 22, 0, "female"),
];

/** 出生头一年、第一步大运那十年、参考年所在的十一年、最后一年、全部可选年份。 */
function windowsOf(full: BaziPaipanView): BaziPaipanYearWindow[] {
	const { from, to } = full.yearRange;
	const first = full.fortune.firstDayunStartYear;
	const reference = Math.min(Math.max(REFERENCE.referenceYear, from + 5), to - 5);
	return [
		{ from, to: from },
		{ from: first, to: first + 9 },
		{ from: reference - 5, to: reference + 5 },
		{ from: to, to },
		{ from, to },
	];
}

function withoutTimeline({
	years: _years,
	interactions: _interactions,
	yearRange: _range,
	...rest
}: BaziPaipanView) {
	return rest;
}

async function fullViewOf(input: ChartCalculationInput) {
	const result = await chartOf(input);
	return { result, full: buildBaziPaipanView(result, REFERENCE) };
}

describe("Given a chart When the view is built for a window of years", () => {
	it("Then every year in the window selects exactly what the full view selects", async () => {
		for (const input of BIRTHS) {
			const { result, full } = await fullViewOf(input);
			for (const years of windowsOf(full)) {
				const partial = buildBaziPaipanView(result, { ...REFERENCE, years });
				expect(partial.yearRange).toEqual(years);
				expect(partial.years.map(({ year }) => year)[0]).toBe(years.from);
				expect(partial.years).toHaveLength(years.to - years.from + 1);
				expect(withoutTimeline(partial)).toEqual(withoutTimeline(full));
				for (let year = years.from; year <= years.to; year++) {
					expect(selectBaziPaipanYear(partial, year)).toEqual(selectBaziPaipanYear(full, year));
				}
			}
		}
	});

	it("Then a window over all selectable years is the full view, byte for byte", async () => {
		for (const input of BIRTHS) {
			const { result, full } = await fullViewOf(input);
			const partial = buildBaziPaipanView(result, { ...REFERENCE, years: full.yearRange });
			expect(JSON.stringify(partial)).toBe(JSON.stringify(full));
		}
	});

	it("Then selecting a year outside the window fails closed", async () => {
		const { result, full } = await fullViewOf(FIRST_BIRTH);
		const first = full.fortune.firstDayunStartYear;
		const partial = buildBaziPaipanView(result, {
			...REFERENCE,
			years: { from: first, to: first + 9 },
		});
		expect(() => selectBaziPaipanYear(partial, first - 1)).toThrow(/outside/);
		expect(() => selectBaziPaipanYear(partial, first + 10)).toThrow(/outside/);
	});
});

describe("Given a window that is not inside the selectable years When the view is built", () => {
	it("Then it is refused, not clamped", async () => {
		const { result, full } = await fullViewOf(FIRST_BIRTH);
		const { from, to } = full.yearRange;
		const bad: BaziPaipanYearWindow[] = [
			{ from: from - 1, to: from + 9 },
			{ from: to - 9, to: to + 1 },
			{ from: from + 5, to: from + 4 },
			{ from: from + 0.5, to: from + 9 },
			{ from: Number.NaN, to: from + 9 },
		];
		for (const years of bad) {
			expect(() => buildBaziPaipanView(result, { ...REFERENCE, years })).toThrow(/years/);
		}
	});

	it("Then any window inside the 120 years from the birth year is accepted", async () => {
		for (const input of BIRTHS) {
			const result = await chartOf(input);
			const years = { from: input.year, to: input.year + 119 };
			expect(buildBaziPaipanView(result, { ...REFERENCE, years }).yearRange).toEqual(years);
		}
	});
});

describe("Given the latest birth the chart accepts When its full view is built", () => {
	it("Then its last selectable year is still inside the 节日 table", async () => {
		const { full } = await fullViewOf(birth(2100, 12, 31, 22, 0, "female"));
		expect(full.yearRange.to).toBeLessThanOrEqual(MONTH_TERM_TABLE_LAST_YEAR);
	});
});
