/**
 * 原局四柱神煞：只读 `tables.getShenShaHits`（`../tables/shensha.ts`，每条查法自带 sourceRef），只取名字。
 *
 * 新写（地基方案阶段 2）：两处来源用的是无出处的旧神煞表（astrozi-ai/bazi `packages/bazi/src/shensha/`、
 * AstroZi 注入的 resolver），这里不沿用。view 不清洗名字、不加解说；同一柱多条查法命中同名神煞时只记一次，
 * 顺序按目录顺序。岁运（大运、流年）神煞未建表，见 #453，view 里这两列为空数组。
 */
import type { ChartSnapshot } from "../snapshot/chart-snapshot.ts";
import { getShenShaHits, type ShenShaChart, type ShenShaPillar } from "../tables/shensha.ts";
import type { BaziPaipanNatalKey } from "./types.ts";
import { BaziPaipanViewError } from "./validate.ts";

const PILLAR_OF: Readonly<Record<BaziPaipanNatalKey, ShenShaPillar>> = { year: "Y", month: "M", day: "D", hour: "H" };

function pillarGanZhi(snapshot: ChartSnapshot, key: BaziPaipanNatalKey) {
  const pillar = snapshot.pillars.find((candidate) => candidate.pillar === key);
  if (pillar === undefined) throw new BaziPaipanViewError(`ChartSnapshot is missing the ${key} pillar`);
  return { stem: pillar.stem.stem, branch: pillar.branch.branch };
}

function shenShaChartOf(snapshot: ChartSnapshot, gender: "male" | "female"): ShenShaChart {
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
  return { year: namesAt("year"), month: namesAt("month"), day: namesAt("day"), hour: namesAt("hour") };
}
