/**
 * 大运行（小运格 + 引擎的 12 步大运）与干支字形表。
 *
 * 自 astrozi-ai/bazi `packages/bazi/src/paipan/fortune.ts` 与 AstroZi
 * `packages/shared/src/domain/bazi/iching-paipan/fortune.ts` 合并（地基方案阶段 2）。
 * 与来源的差异：不再把引擎的大运往后「推算」补满 12 步；调用方以 `majorPeriodCount: 12` 排盘，少一步即抛错。
 *
 * 大运落到公历年：第 i 步（0 起）占 `startDate.year + 10i` 起的十个公历年。这是沿用 AstroZi 表的按年取整，
 * 书中没有出处（`unresolved`，见 `./source-refs.ts` 的 `dayun-calendar-years`）；精确换运月在起运行。
 */
import {
	BRANCH_ELEMENTS,
	BRANCHES,
	type BranchName,
	STEM_ELEMENTS,
	STEMS,
	type StemName,
} from "@iching/core";
import { BRANCH_HIDDEN_STEMS } from "../chart/constants.ts";
import { type LuckInputSnapshot, tenGodOf } from "../snapshot/chart-snapshot.ts";
import type { QiyunTiming } from "./qiyun.ts";
import type { BaziPaipanFortune, BaziPaipanFortuneDayun, BaziPaipanGlyphs } from "./types.ts";
import { BaziPaipanViewError } from "./validate.ts";

/** 排盘表的大运格数。 */
export const PAIPAN_DAYUN_COUNT = 12;

/** 快照里的大运步数必须正好 12：不推算、不截短。 */
export function requireTwelveDayun(luck: LuckInputSnapshot | null): LuckInputSnapshot {
	if (luck === null || luck.dayun.length !== PAIPAN_DAYUN_COUNT) {
		const count = luck === null ? "no luck" : `${luck.dayun.length} major periods`;
		throw new BaziPaipanViewError(
			`requires exactly ${PAIPAN_DAYUN_COUNT} major periods (calculate with majorPeriodCount: ${PAIPAN_DAYUN_COUNT}); got ${count}`,
		);
	}
	return luck;
}

/** 大运按所占公历年计虚岁，与流年行同一算法（见 `source-refs.ts` 的 `dayun-nominal-age`）；快照的 `startAge` 是起运实岁，不进表。 */
function dayunRow(
	luck: LuckInputSnapshot,
	timing: QiyunTiming,
	birthYear: number,
): BaziPaipanFortuneDayun[] {
	return luck.dayun.map((period, index) => {
		const startYear = timing.startDateYear + 10 * index;
		const startAge = startYear - birthYear + 1;
		return {
			stem: period.stem.stem,
			branch: period.branch.branch,
			startAge,
			endAge: startAge + 9,
			startYear,
		};
	});
}

function xiaoyunOf(birthYear: number, firstDayunStartYear: number): BaziPaipanFortune["xiaoyun"] {
	const endAge = firstDayunStartYear - birthYear;
	return endAge > 0 ? { label: `1-${endAge}`, startAge: 1, endAge } : null;
}

export function buildFortune(
	luck: LuckInputSnapshot,
	timing: QiyunTiming,
	birthYear: number,
): BaziPaipanFortune {
	const dayun = dayunRow(requireTwelveDayun(luck), timing, birthYear);
	const firstDayunStartYear = timing.startDateYear;
	return { xiaoyun: xiaoyunOf(birthYear, firstDayunStartYear), firstDayunStartYear, dayun };
}

function primaryHiddenStem(branch: BranchName): StemName {
	const primary = BRANCH_HIDDEN_STEMS[branch].find((hidden) => hidden.type === "primary");
	if (primary === undefined)
		throw new BaziPaipanViewError(`BRANCH_HIDDEN_STEMS has no primary stem for ${branch}`);
	return primary.stem;
}

/** 十干十二支的五行与十神；支的十神取本气藏干。 */
export function buildGlyphs(dayMaster: StemName): BaziPaipanGlyphs {
	const stems = STEMS.map((stem) => [
		stem,
		{ element: STEM_ELEMENTS[stem], tenGod: tenGodOf(dayMaster, stem) },
	]);
	const branches = BRANCHES.map((branch) => [
		branch,
		{ element: BRANCH_ELEMENTS[branch], tenGod: tenGodOf(dayMaster, primaryHiddenStem(branch)) },
	]);
	return {
		stems: Object.fromEntries(stems) as BaziPaipanGlyphs["stems"],
		branches: Object.fromEntries(branches) as BaziPaipanGlyphs["branches"],
	};
}
