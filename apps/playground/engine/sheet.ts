// input → @iching/core calendar → chart engine → 排盘 view, cached by the normalised input.
import { BasicChartCalculator, calendar, view } from "../../../packages/bazi/nsh/iching-bazi";

type BirthInput = calendar.BirthInput;
type ChartCalculationInput = Parameters<BasicChartCalculator["calculateBasicChart"]>[0];

/**
 * How every chart here is cast (see `CONVENTION_LINE`): the clock read at a fixed UTC+8 with no daylight
 * saving, the day changing at 子初 (23:00), no true solar time. The view wants all twelve engine 大运.
 */
const CONVENTIONS = {
  utcOffsetMinutes: 480,
  standardOffsetMinutes: 480,
  dayBoundaryRule: "zi-hour-23",
  trueSolarTimePolicy: "none",
} as const;
const MAJOR_PERIOD_COUNT = 12;

/** One computed chart: the Gregorian moment the engine used, its lunar reading and the 7 × 13 view. */
export interface Sheet {
  input: BirthInput;
  moment: ChartCalculationInput;
  lunar: ReturnType<typeof calendar.lunarLabelOf>;
  pillars: string;
  view: view.BaziPaipanView;
}

/** "Today" for the default selected year and the active 流月 cell. */
export interface Reference {
  year: number;
  month: number;
}

const CACHE_SIZE = 16;
const cache = new Map<string, Promise<Sheet>>();

/** The engine's own moment is the key: a lunar and a Gregorian entry of the same day share a sheet. */
function keyOf(moment: ChartCalculationInput, reference: Reference): string {
  const { year, month, day, hour, minute, gender } = moment;
  return [year, month, day, hour, minute, gender, reference.year, reference.month].join("|");
}

async function compute(input: BirthInput, moment: ChartCalculationInput, reference: Reference): Promise<Sheet> {
  const chart = await new BasicChartCalculator().calculateBasicChart(moment, {
    includeTenGods: true,
    includeMajorPeriods: true,
    includeNaYin: true,
    validateInput: true,
    majorPeriodCount: MAJOR_PERIOD_COUNT,
  });
  const { year, month, day, hour } = chart.fourPillars;
  return {
    input,
    moment,
    lunar: calendar.lunarLabelOf(moment),
    pillars: [year, month, day, hour].map((pillar) => `${pillar.stem}${pillar.branch}`).join(" "),
    view: view.buildBaziPaipanView(chart, { referenceYear: reference.year, referenceMonth: reference.month }),
  };
}

/**
 * The sheet for a birth input. A moment already computed comes from the cache; an input that
 * cannot be converted throws `BirthInputError` before anything is computed or cached.
 */
export function loadSheet(input: BirthInput, reference: Reference): Promise<Sheet> {
  const moment: ChartCalculationInput = { ...calendar.toGregorianBirth(input), ...CONVENTIONS };
  const key = keyOf(moment, reference);
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = compute(input, moment, reference);
  cache.set(key, pending);
  pending.catch(() => cache.delete(key));
  if (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return pending;
}

/** How many charts the cache holds (for tests). */
export function cachedSheets(): number {
  return cache.size;
}
