// The hooks the pages read: the chart as a resource, the selected year's sheet as a lookup.
import { type Accessor, resource, signal } from "nsh";
import { type calendar, view } from "../../../packages/bazi/nsh/iching-bazi";
import { loadSheet, type Reference, type Sheet } from "./sheet";

export function today(): Reference {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** The chart for `input`, computed once per moment (see `loadSheet`); `undefined` while it loads. */
export function useSheet(input: Accessor<calendar.BirthInput | null>) {
  return resource(input, (birth) => loadSheet(birth, today()));
}

/** Today's year, clamped into the chart's span. */
function defaultYearOf(sheet: view.BaziPaipanView): number {
  const { from, to } = sheet.yearRange;
  return Math.min(Math.max(sheet.reference.year, from), to);
}

/** The selected year, starting on today; the fortune table's paging and expansion are its own. */
export function useSelection(sheet: Accessor<Sheet>) {
  const year = signal(defaultYearOf(sheet().view));
  const selection = () => view.selectBaziPaipanYear(sheet().view, year());
  return { year, selection };
}
