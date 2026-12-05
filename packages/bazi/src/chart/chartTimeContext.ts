import { assertGregorianClock } from "@iching/core/calendar";
import {
	resolveBirthInstant,
	solarClockOf,
	type WallClockTime,
	wallClockAt,
} from "@iching/core/time";
import type { BasicChartResult, ChartCalculationInput, ChartTimeContext } from "./types.ts";
import { ChartCalculationError } from "./types.ts";

/**
 * The engine takes Gregorian birth input only. A lunar date (leap month
 * included) is converted once by the Host at its boundary — AstroZi's
 * `toBaziInput` already does — so a lunar flag reaching core is refused with a
 * named error instead of being read as a Gregorian date.
 */
export function assertGregorianChartInput(input: ChartCalculationInput): void {
	const { isLunar, isLeapMonth } = input as { isLunar?: unknown; isLeapMonth?: unknown };
	const accepted = (value: unknown) => value === undefined || value === false;
	if (!accepted(isLunar) || !accepted(isLeapMonth)) {
		throw new ChartCalculationError(
			`农历输入不受支持：引擎只收公历出生时刻，农历（含闰月）须由 Host 在边界换算为公历（isLunar=${String(isLunar)}, isLeapMonth=${String(isLeapMonth)}）`,
			"LUNAR_INPUT_UNSUPPORTED",
			{ isLunar, isLeapMonth },
		);
	}
}

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

/**
 * The single derivation of the chart's times from chart input. The clock is checked as a
 * calendar date first (`assertGregorianClock`), then read using the declared timezone or offsets; Beijing time is the real
 * moment plus eight hours and may fall before 1900 (midnight opening 1900 in Shanghai local
 * mean time falls about six minutes before midnight closing 1899 in Beijing time), so it is
 * never put through input validation.
 *
 * `beijingTime` is only a way of writing the real moment (UTC + 8h) for the solar-term
 * comparison of 年柱、月柱、起运; it is not a conversion of the birth to Beijing time. 日柱、时柱
 * read `dayHourTime`: the birthplace standard clock under `none`, the true solar clock under the
 * two solar policies (`author_guidance: AstroZi, 2026-11-09`, fortune-algo #63 裁定 1（评论 6731954492）).
 */
export function buildChartTimeContext(
	input: ChartCalculationInput,
	asOfContext?: ChartTimeContext["asOfContext"],
): ChartTimeContext {
	assertGregorianChartInput(input);
	const {
		year,
		month,
		day,
		hour,
		minute,
		second,
		gender: _gender,
		options: _options,
		trueSolarTimePolicy,
		dayBoundaryRule: _dayBoundaryRule,
		longitude,
		isLunar: _isLunar,
		isLeapMonth: _isLeapMonth,
		...timezoneInput
	} = input as ChartCalculationInput & { isLunar?: false; isLeapMonth?: false };
	const clock: WallClockTime = { year, month, day, hour, minute: minute || 0, second: second || 0 };
	assertGregorianClock(clock);
	const birthInstant = resolveBirthInstant(clock, timezoneInput, trueSolarTimePolicy);
	const trueSolarTime = solarClockOf(birthInstant.utcMillis, trueSolarTimePolicy, longitude);
	return {
		clockTime: clock,
		beijingTime: wallClockAt(birthInstant.utcMillis + BEIJING_OFFSET_MS),
		standardTime: birthInstant.standardTime,
		dayHourTime: trueSolarTime === null ? birthInstant.standardTime : trueSolarTime.solarTime,
		birthInstant,
		trueSolarTime,
		asOfContext,
	};
}

export function toSolarDate(context: ChartTimeContext): BasicChartResult["solarDate"] {
	const { year, month, day, hour, minute } = context.clockTime;
	return { year, month, day, hour, minute };
}
