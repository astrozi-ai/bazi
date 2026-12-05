/**
 * 神煞列：原局四柱只读 `tables.getShenShaHits`（`../tables/shensha.ts`），大运、流年只读
 * `tables.getLuckShenShaHits`（`../tables/shensha-luck.ts`，#453）；每条查法自带 sourceRef，这里只取名字。
 *
 * 新写（地基方案阶段 2）：两处来源用的是无出处的旧神煞表（astrozi-ai/bazi `packages/bazi/src/shensha/`、
 * AstroZi 注入的 resolver），这里不沿用。view 不清洗名字、不加解说；同一柱多条查法命中同名神煞时只记一次，
 * 顺序按目录顺序。哪些神煞套岁运由岁运目录决定，view 不另筛。
 */
import type { ChartSnapshot } from "../snapshot/chart-snapshot.ts";
import {
	getShenShaHits,
	type ShenShaChart,
	type ShenShaGanZhi,
	type ShenShaPillar,
} from "../tables/shensha.ts";
import { getLuckShenShaHits, type LuckColumn } from "../tables/shensha-luck.ts";
import type { BaziPaipanNatalKey } from "./types.ts";
import { BaziPaipanViewError } from "./validate.ts";

const PILLAR_OF: Readonly<Record<BaziPaipanNatalKey, ShenShaPillar>> = {
	year: "Y",
	month: "M",
	day: "D",
	hour: "H",
};

function pillarGanZhi(snapshot: ChartSnapshot, key: BaziPaipanNatalKey) {
	const pillar = snapshot.pillars.find((candidate) => candidate.pillar === key);
	if (pillar === undefined)
		throw new BaziPaipanViewError(`ChartSnapshot is missing the ${key} pillar`);
	return { stem: pillar.stem.stem, branch: pillar.branch.branch };
}

export function shenShaChartOf(snapshot: ChartSnapshot, gender: "male" | "female"): ShenShaChart {
	return {
		Y: pillarGanZhi(snapshot, "year"),
		M: pillarGanZhi(snapshot, "month"),
		D: pillarGanZhi(snapshot, "day"),
		H: pillarGanZhi(snapshot, "hour"),
		gender,
	};
}

/** 原局每柱命中的神煞名。 */
export function natalShenShaOf(
	snapshot: ChartSnapshot,
	gender: "male" | "female",
): Record<BaziPaipanNatalKey, string[]> {
	const hits = getShenShaHits(shenShaChartOf(snapshot, gender));
	const namesAt = (key: BaziPaipanNatalKey) => [
		...new Set(hits.filter((hit) => hit.pos === PILLAR_OF[key]).map((hit) => hit.name)),
	];
	return {
		year: namesAt("year"),
		month: namesAt("month"),
		day: namesAt("day"),
		hour: namesAt("hour"),
	};
}

/** 一根岁运柱（大运或流年）命中的岁运神煞名，按目录顺序、同名只记一次。 */
export function luckShenShaOf(
	chart: ShenShaChart,
	column: LuckColumn,
	ganZhi: ShenShaGanZhi,
): string[] {
	return [...new Set(getLuckShenShaHits(chart, { column, ganZhi }).map((hit) => hit.name))];
}
