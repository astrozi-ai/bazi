/**
 * 起运行：整数岁、月与换运年、月，严格读引擎给的值，缺字段或非整数即抛错。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/qiyun.ts` 与 AstroZi `packages/shared/src/domain/bazi/iching-paipan/qiyun.ts`
 * 合并（地基方案阶段 2）。起运本身是 tyme4ts `ChildLimit`（`IMPLEMENTED_CALCULATION_CONVENTIONS.qiyunMethod`），
 * 这里只排版，不再推算；文字格式沿用 AstroZi 表（「7岁2个月」「逢7字年8月换大运」）。
 */
import type { LuckInputSnapshot } from "../snapshot/chart-snapshot.ts";
import type { MajorPeriodCalculation } from "../chart/types.ts";
import type { BaziPaipanQiyun } from "./types.ts";
import { BaziPaipanViewError, requireIntInRange } from "./validate.ts";

/** 起运的四个整数：岁、月（快照与 `majorPeriods.startMonth`）和换运时刻的年、月（`majorPeriods.startDate`）。 */
export interface QiyunTiming {
  startAge: number;
  startMonth: number;
  startDateYear: number;
  startDateMonth: number;
}

const MAX_SAFE = Number.MAX_SAFE_INTEGER;

export function validateQiyunTiming(timing: QiyunTiming): QiyunTiming {
  return {
    startAge: requireIntInRange(timing.startAge, "qiyun.startAge", 0, MAX_SAFE),
    startMonth: requireIntInRange(timing.startMonth, "qiyun.startMonth", 0, 11),
    startDateYear: requireIntInRange(timing.startDateYear, "qiyun.startDateYear", -MAX_SAFE, MAX_SAFE),
    startDateMonth: requireIntInRange(timing.startDateMonth, "qiyun.startDateMonth", 1, 12),
  };
}

/** 起运岁读快照 `luck.startAge`；月和换运年月只读 `majorPeriods.startMonth`、`startDate`。 */
export function qiyunTimingOf(periods: MajorPeriodCalculation, luck: LuckInputSnapshot): QiyunTiming {
  const { startMonth, startDate } = periods;
  if (startMonth === undefined || startDate === undefined) {
    throw new BaziPaipanViewError("majorPeriods.startMonth and majorPeriods.startDate are required for 起运");
  }
  return validateQiyunTiming({
    startAge: luck.startAge,
    startMonth,
    startDateYear: startDate.year,
    startDateMonth: startDate.month,
  });
}

/** 起运行文字。 */
export function buildQiyun(timing: QiyunTiming): BaziPaipanQiyun {
  const valid = validateQiyunTiming(timing);
  const changeYearDigit = Math.abs(valid.startDateYear % 10);
  return {
    years: valid.startAge,
    months: valid.startMonth,
    changeYearDigit,
    changeMonth: valid.startDateMonth,
    ageText: `${valid.startAge}岁${valid.startMonth}个月`,
    changeText: `逢${changeYearDigit}字年${valid.startDateMonth}月换大运`,
  };
}
