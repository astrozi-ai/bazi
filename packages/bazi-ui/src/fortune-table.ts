// The 大运 / 流年 / 流月 fortune table as cells, framework-free. @iching/bazi/view leaves the default year,
// paging and expansion to the app; this is that app part, read off the view by lookups only. Cells carry
// 干支 glyphs; renderers read each glyph's element and ten god from `view.glyphs`.
import type { view as paipan } from "./engine";

type View = paipan.BaziPaipanView;

export type FortuneCell =
  | { type: "back" | "back_liyue" | "empty" | "more" | "more_liyue" }
  | { type: "xiaoyun"; age: number; endAge: number; isActive: boolean; label: string }
  | { type: "dayun"; age: number; endAge: number; gan: string; isActive: boolean; year: number; zhi: string }
  | { type: "liunian"; age: number; gan: string; isActive: boolean; year: number; zhi: string }
  | {
      type: "liyue_detail" | "liyue_simple";
      dateStr: string;
      gan: string;
      isActive: boolean;
      month: number;
      solarTerm: string;
      year: number;
      zhi: string;
    };

/** Paging and expansion of the fortune table (local to the screen). */
export interface FortuneTableState {
  dayunPage: number;
  expandedDayunAge: number | null;
  expandedLiunianYear: number | null;
  liuyuePage: number;
}

export const FORTUNE_INITIAL_STATE: FortuneTableState = {
  dayunPage: 0,
  expandedDayunAge: null,
  expandedLiunianYear: null,
  liuyuePage: 0,
};

const ROW_SIZE = 10;
const DAYUN_FIRST_PAGE_SIZE = 8;
const LIUYUE_FIRST_PAGE_SIZE = 9;
const NEXT_PAGE_START = 3;
const NEXT_PAGE_SIZE = 9;

/** The year selected when a chart opens: today, clamped into the view's selectable years. */
export function defaultYearOf(view: View): number {
  const { from, to } = view.yearRange;
  return Math.min(Math.max(view.reference.year, from), to);
}

/** Page 0 shows the first items; later pages start at the fourth item. */
function pageItems<T>(items: readonly T[], page: number, firstPageSize: number): T[] {
  if (page === 0) return items.slice(0, firstPageSize);
  return items.slice(NEXT_PAGE_START, NEXT_PAGE_START + NEXT_PAGE_SIZE);
}

function emptyRow(): FortuneCell[] {
  return Array.from({ length: ROW_SIZE }, () => ({ type: "empty" }));
}

function yearEntry(view: View, year: number): paipan.BaziPaipanYear {
  const entry = view.years[year - view.yearRange.from];
  if (!entry || entry.year !== year) {
    throw new Error(`BaZi fortune table: year ${year} is outside ${view.yearRange.from}..${view.yearRange.to}`);
  }
  return entry;
}

function xiaoyunCell(view: View, selectedYear: number): FortuneCell | null {
  const { firstDayunStartYear, xiaoyun } = view.fortune;
  if (!xiaoyun) return null;
  const isActive = selectedYear >= view.birthYear && selectedYear < firstDayunStartYear;
  return { type: "xiaoyun", label: xiaoyun.label, age: xiaoyun.startAge, endAge: xiaoyun.endAge, isActive };
}

function dayunCell(item: paipan.BaziPaipanFortuneDayun, selectedYear: number): FortuneCell {
  const isActive = selectedYear >= item.startYear && selectedYear < item.startYear + 10;
  return {
    type: "dayun",
    year: item.startYear,
    age: item.startAge,
    endAge: item.endAge,
    gan: item.stem,
    zhi: item.branch,
    isActive,
  };
}

/** 大运 row: 小运 (when the chart has one) and eight 大运 on page 0, the later 大运 on page 1, a pager last. */
function dayunRow(view: View, selectedYear: number, page: number): FortuneCell[] {
  const row = emptyRow();
  const xiaoyun = page === 0 ? xiaoyunCell(view, selectedYear) : null;
  if (xiaoyun) row[0] = xiaoyun;
  const offset = xiaoyun ? 1 : 0;
  for (const [index, item] of pageItems(view.fortune.dayun, page, DAYUN_FIRST_PAGE_SIZE).entries()) {
    row[offset + index] = dayunCell(item, selectedYear);
  }
  if (view.fortune.dayun.length > DAYUN_FIRST_PAGE_SIZE) row[ROW_SIZE - 1] = { type: page === 0 ? "more" : "back" };
  return row;
}

function liunianCell(view: View, year: number, selectedYear: number): FortuneCell {
  const entry = yearEntry(view, year);
  const { stem, branch } = entry.ganZhi;
  return { type: "liunian", year, age: entry.age, gan: stem, zhi: branch, isActive: year === selectedYear };
}

/**
 * The years of the 流年 row: the expanded 大运's decade, else the 小运 years (birth year to the year before
 * the first 大运), else the decade of the 大运 holding the selected year.
 */
function liunianWindow(view: View, selectedYear: number, expandedDayunAge: number | null): { start: number; count: number } {
  const expanded = view.fortune.dayun.find((item) => item.startAge === expandedDayunAge);
  if (expanded) return { start: expanded.startYear, count: ROW_SIZE };
  const { firstDayunStartYear } = view.fortune;
  if (selectedYear < firstDayunStartYear) return { start: view.birthYear, count: firstDayunStartYear - view.birthYear };
  const holding = view.fortune.dayun.find((item) => selectedYear >= item.startYear && selectedYear < item.startYear + 10);
  if (!holding) throw new Error(`BaZi fortune table: no 大运 holds ${selectedYear}`);
  return { start: holding.startYear, count: ROW_SIZE };
}

/** 流年 row: ten cells, the window's years first and empty cells after them. */
function liunianRow(view: View, selectedYear: number, expandedDayunAge: number | null): FortuneCell[] {
  const { start, count } = liunianWindow(view, selectedYear, expandedDayunAge);
  return Array.from({ length: ROW_SIZE }, (_, offset): FortuneCell =>
    offset < count ? liunianCell(view, start + offset, selectedYear) : { type: "empty" },
  );
}

type LiuyueSource = { cellType: "liyue_detail" | "liyue_simple"; year: number };

/** The expanded 流年 when it is in the visible row, else the selected year. */
function liuyueSource(liunian: FortuneCell[], selectedYear: number, expandedYear: number | null): LiuyueSource {
  const expanded = liunian.find((cell) => cell.type === "liunian" && cell.year === expandedYear);
  if (expanded?.type === "liunian") return { cellType: "liyue_detail", year: expanded.year };
  return { cellType: "liyue_simple", year: selectedYear };
}

/** 流月 row: one page of the year's twelve months, active on the reference month of the selected year. */
function liuyueRow(view: View, source: LiuyueSource, selectedYear: number, page: number): FortuneCell[] {
  const row = emptyRow();
  const months = pageItems(yearEntry(view, source.year).liuyue, page, LIUYUE_FIRST_PAGE_SIZE);
  for (const [index, month] of months.entries()) {
    const isActive = source.year === selectedYear && view.reference.month === month.month;
    const { stem, branch, solarTerm, dateStr } = month;
    row[index] = { type: source.cellType, year: source.year, month: month.month, gan: stem, zhi: branch, solarTerm, dateStr, isActive };
  }
  row[ROW_SIZE - 1] = { type: page === 0 ? "more_liyue" : "back_liyue" };
  return row;
}

/** The three rows (大运, 流年, 流月) for a selected year. */
export function buildFortuneRows(view: View, selectedYear: number, state: FortuneTableState): FortuneCell[][] {
  const dayun = dayunRow(view, selectedYear, state.dayunPage);
  const liunian = liunianRow(view, selectedYear, state.expandedDayunAge);
  const source = liuyueSource(liunian, selectedYear, state.expandedLiunianYear);
  return [dayun, liunian, liuyueRow(view, source, selectedYear, state.liuyuePage)];
}

/** 大运 row press: a pager turns the page; a 大运 toggles its decade; 小运 clears the expansion. */
function nextDayunState(state: FortuneTableState, cell: FortuneCell): FortuneTableState {
  if (cell.type === "more" || cell.type === "back") {
    return { ...state, dayunPage: cell.type === "more" ? 1 : 0, expandedDayunAge: null, expandedLiunianYear: null };
  }
  if (cell.type === "xiaoyun") return { ...state, expandedDayunAge: null, expandedLiunianYear: null };
  if (cell.type !== "dayun") return state;
  const expandedDayunAge = state.expandedDayunAge === cell.age ? null : cell.age;
  return { ...state, expandedDayunAge, expandedLiunianYear: null };
}

function nextLiunianState(state: FortuneTableState, cell: FortuneCell): FortuneTableState {
  if (cell.type !== "liunian") return state;
  const expandedLiunianYear = state.expandedLiunianYear === cell.year ? null : cell.year;
  return { ...state, expandedLiunianYear, liuyuePage: 0 };
}

function nextLiuyueState(state: FortuneTableState, cell: FortuneCell): FortuneTableState {
  if (cell.type === "more_liyue") return { ...state, liuyuePage: 1 };
  if (cell.type === "back_liyue") return { ...state, liuyuePage: 0 };
  return state;
}

const NEXT_STATE_BY_ROW = [nextDayunState, nextLiunianState, nextLiuyueState];

/** Paging and expansion after a press in row `rowIndex` (0 大运, 1 流年, 2 流月). */
export function nextFortuneState(state: FortuneTableState, rowIndex: number, cell: FortuneCell): FortuneTableState {
  const next = NEXT_STATE_BY_ROW[rowIndex];
  return next ? next(state, cell) : state;
}
