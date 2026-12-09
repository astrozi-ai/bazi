/**
 * `buildBaziPaipanView`：一张 `BasicChartResult` → 一份可 JSON 往返的排盘 view。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/build-view.ts` 与 AstroZi
 * `packages/shared/src/domain/bazi/iching-paipan/build-view.ts` 合并（地基方案阶段 2）。
 *
 * 读法：内部调 `toChartSnapshot`，原局与大运各列的十神、藏干都读快照；`result` 只另读
 * `majorPeriods.startDate`、`startMonth`（大运落年与起运行）。必须正好 12 步大运（`majorPeriodCount: 12`），
 * 否则抛错。快照的计算约定按引擎实际算法给：时区、真太阳时策略、换日规则取自 `result.input`（`toChartSnapshot`
 * 会逐项核对），历法和起运法取 `IMPLEMENTED_CALCULATION_CONVENTIONS` 里唯一实现的一档（引擎只收公历、只用
 * tyme4ts ChildLimit）；这份快照只在 view 内部用，不外露，也不改变 ChartSnapshot 的形状与 chartHash。
 */
import {
	type CalculationConventions,
	IMPLEMENTED_CALCULATION_CONVENTIONS,
	STEM_ELEMENTS,
} from "@iching/core";
import type { BasicChartResult, ChartCalculationInput } from "../chart/types.ts";
import {
	type ChartSnapshot,
	type PillarSnapshot,
	toChartSnapshot,
} from "../snapshot/chart-snapshot.ts";
import { buildFortune, buildGlyphs, requireTwelveDayun } from "./fortune.ts";
import { buildInteractions } from "./interactions.ts";
import { type ColumnContext, columnContextOf, columnOfSnapshot } from "./pillar-column.ts";
import { buildQiyun, type QiyunTiming, qiyunTimingOf } from "./qiyun.ts";
import { natalShenShaOf, shenShaChartOf } from "./shensha.ts";
import {
	BAZI_PAIPAN_VIEW_VERSION,
	type BaziPaipanFortune,
	type BaziPaipanNatalKey,
	type BaziPaipanTable,
	type BaziPaipanView,
	type BaziPaipanYearWindow,
	type BuildBaziPaipanViewOptions,
} from "./types.ts";
import { BaziPaipanViewError, requireCalendarYear, requireIntInRange } from "./validate.ts";
import { buildYears, dayunSpanForYear, dayunSpansOf } from "./years.ts";

function onlyImplemented<T>(values: readonly T[], what: string): T {
	const [only] = values;
	if (values.length !== 1 || only === undefined) {
		throw new BaziPaipanViewError(
			`cannot name the engine's ${what}: ${values.length} implemented choices`,
		);
	}
	return only;
}

function zoneOf(input: ChartCalculationInput) {
	if (input.timezone !== undefined) return { timezone: input.timezone };
	return {
		utcOffsetMinutes: input.utcOffsetMinutes,
		standardOffsetMinutes: input.standardOffsetMinutes,
	};
}

/** 引擎算这张盘实际用的约定。 */
function engineConventionsOf(input: ChartCalculationInput): CalculationConventions {
	return {
		...zoneOf(input),
		calendar: onlyImplemented(IMPLEMENTED_CALCULATION_CONVENTIONS.calendar, "calendar"),
		trueSolarTimePolicy: input.trueSolarTimePolicy,
		dayBoundaryRule: input.dayBoundaryRule,
		qiyunMethod: onlyImplemented(IMPLEMENTED_CALCULATION_CONVENTIONS.qiyunMethod, "qiyunMethod"),
	};
}

type NatalPillars = Record<BaziPaipanNatalKey, PillarSnapshot>;

function natalPillarsOf(snapshot: ChartSnapshot): NatalPillars {
	const at = (key: BaziPaipanNatalKey) => {
		const pillar = snapshot.pillars.find((candidate) => candidate.pillar === key);
		if (pillar === undefined)
			throw new BaziPaipanViewError(`ChartSnapshot is missing the ${key} pillar`);
		return pillar;
	};
	return { year: at("year"), month: at("month"), day: at("day"), hour: at("hour") };
}

function natalColumns(context: ColumnContext, natal: NatalPillars): BaziPaipanTable["natal"] {
	const column = (pillar: PillarSnapshot) => columnOfSnapshot(context, pillar.stem, pillar.branch);
	return {
		year: column(natal.year),
		month: column(natal.month),
		day: columnOfSnapshot(context, natal.day.stem, natal.day.branch, "日主"),
		hour: column(natal.hour),
	};
}

function birthOf(snapshot: ChartSnapshot) {
	if (snapshot.inputKind !== "birth" || snapshot.birthInput === null) {
		throw new BaziPaipanViewError("requires a birth ChartSnapshot");
	}
	return snapshot.birthInput;
}

function referenceOf(options: BuildBaziPaipanViewOptions) {
	return {
		year: requireCalendarYear(options.referenceYear, "referenceYear"),
		month: requireIntInRange(options.referenceMonth, "referenceMonth", 1, 12),
	};
}

function majorPeriodsOf(result: BasicChartResult) {
	if (result.majorPeriods === undefined)
		throw new BaziPaipanViewError("requires majorPeriods (luck)");
	return result.majorPeriods;
}

function yearRangeOf(fortune: BaziPaipanFortune, birthYear: number) {
	const last = fortune.dayun[fortune.dayun.length - 1];
	if (last === undefined) throw new BaziPaipanViewError("fortune has no 大运");
	return { from: birthYear, to: last.startYear + 9 };
}

/** 要算的年份：不给 `window` 就是全部可选年份；给了必须整段落在里面。 */
function computedYearRangeOf(full: BaziPaipanYearWindow, window?: BaziPaipanYearWindow) {
	if (window === undefined) return full;
	const from = requireCalendarYear(window.from, "years.from");
	const to = requireCalendarYear(window.to, "years.to");
	if (from > to || from < full.from || to > full.to) {
		throw new BaziPaipanViewError(
			`years ${from}..${to} is not inside the selectable years ${full.from}..${full.to}`,
		);
	}
	return { from, to };
}

interface ChartParts {
	snapshot: ChartSnapshot;
	context: ColumnContext;
	fortune: BaziPaipanFortune;
	birthYear: number;
}

function timelineOf(
	{ snapshot, context, fortune, birthYear }: ChartParts,
	window?: BaziPaipanYearWindow,
) {
	const yearRange = computedYearRangeOf(yearRangeOf(fortune, birthYear), window);
	const spans = dayunSpansOf(fortune);
	const shenShaChart = shenShaChartOf(snapshot, birthOf(snapshot).gender);
	const years = buildYears(
		{ birthYear, column: context, spans, shenShaChart },
		yearRange.from,
		yearRange.to,
	);
	const inputs = years.map(({ year }) => ({
		year,
		dayun: dayunSpanForYear(spans, year)?.ganZhi ?? null,
	}));
	return { yearRange, years, interactions: buildInteractions(snapshot, inputs) };
}

function buildTable(parts: ChartParts, natal: NatalPillars, timing: QiyunTiming): BaziPaipanTable {
	const { snapshot, context } = parts;
	return {
		natal: natalColumns(context, natal),
		natalShenSha: natalShenShaOf(snapshot, birthOf(snapshot).gender),
		dayunColumns: requireTwelveDayun(snapshot.luck).dayun.map((period) =>
			columnOfSnapshot(context, period.stem, period.branch),
		),
		qiyun: buildQiyun(timing),
	};
}

/** 一张盘的完整排盘 view。 */
export function buildBaziPaipanView(
	result: BasicChartResult,
	options: BuildBaziPaipanViewOptions,
): BaziPaipanView {
	const reference = referenceOf(options);
	const snapshot = toChartSnapshot(result, engineConventionsOf(result.input));
	const birth = birthOf(snapshot);
	const luck = requireTwelveDayun(snapshot.luck);
	const timing = qiyunTimingOf(majorPeriodsOf(result), luck);
	const natal = natalPillarsOf(snapshot);
	const context = columnContextOf(snapshot.dayMaster, natal.month.branch.branch);
	const parts: ChartParts = {
		snapshot,
		context,
		fortune: buildFortune(luck, timing, birth.year),
		birthYear: birth.year,
	};
	const { yearRange, years, interactions } = timelineOf(parts, options.years);
	return {
		version: BAZI_PAIPAN_VIEW_VERSION,
		reference,
		birthYear: birth.year,
		gender: birth.gender,
		dayMaster: { stem: snapshot.dayMaster, element: STEM_ELEMENTS[snapshot.dayMaster] },
		yearRange,
		table: buildTable(parts, natal, timing),
		fortune: parts.fortune,
		glyphs: buildGlyphs(snapshot.dayMaster),
		years,
		interactions,
	};
}
