/**
 * 整数与范围校验：不取整、不夹取、不补默认值，越界即抛错。
 *
 * 自 AstroZi `packages/shared/src/domain/bazi/iching-paipan/qiyun.ts` 拆出（地基方案阶段 2）。
 */

export class BaziPaipanViewError extends Error {
  constructor(message: string) {
    super(`BaZi 排盘 view: ${message}`);
    this.name = "BaziPaipanViewError";
  }
}

/** tyme4ts 收的公历年份范围。 */
export const CALENDAR_YEAR_MIN = 1;
export const CALENDAR_YEAR_MAX = 9999;

export function requireIntInRange(value: number, label: string, min: number, max: number): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new BaziPaipanViewError(`invalid ${label} (${String(value)})`);
  }
  return value;
}

export function requireCalendarYear(value: number, label: string): number {
  return requireIntInRange(value, label, CALENDAR_YEAR_MIN, CALENDAR_YEAR_MAX);
}
