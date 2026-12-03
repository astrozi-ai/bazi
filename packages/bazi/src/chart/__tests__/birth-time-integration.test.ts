/**
 * 出生时刻进排盘的集成用例：`@iching/core` 的历法和时间层接进 @iching/bazi 之后，
 * 公历、农历同一时刻同一张盘，负夏令时在真太阳时档放宽，时区数据初始化一次。
 * 自 `src/input/*.test.ts` 迁出（地基方案阶段 2：历法收进 @iching/core）。
 */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import type { CalculationConventions } from "@iching/core";
import { type BirthInput, toGregorianBirth } from "@iching/core/calendar";
import { toChartSnapshot } from "../../snapshot/chart-snapshot.ts";
import { BasicChartCalculator } from "../BasicChartCalculator.ts";
import { ChartUtils } from "../index.ts";

const NOON: Omit<BirthInput, "calendar" | "year" | "month" | "day" | "isLeapMonth"> = {
  hour: 12,
  minute: 0,
  second: 0,
  gender: "female",
};

describe("Given a birth moment When it enters the chart engine", () => {
  it("Then the same moment entered as 公历 or 农历 gives the same pillars and the same snapshot hash", async () => {
    const conventions: CalculationConventions = {
      calendar: "gregorian",
      timezone: "Asia/Shanghai",
      trueSolarTimePolicy: "none",
      dayBoundaryRule: "zi-hour-23",
      qiyunMethod: "tyme4ts-child-limit",
    };
    const [gregorian, lunar] = await Promise.all(
      [
        toGregorianBirth({ ...NOON, calendar: "gregorian", year: 2001, month: 6, day: 15 }),
        toGregorianBirth({ ...NOON, calendar: "chinese-lunar", year: 2001, month: 4, day: 24, isLeapMonth: true }),
      ].map(async (input) =>
        toChartSnapshot(
          await ChartUtils.calculateFullChart({ ...input, timezone: "Asia/Shanghai", dayBoundaryRule: "zi-hour-23", trueSolarTimePolicy: "none" }),
          conventions,
        ),
      ),
    );
    const hashOf = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
    expect(lunar!.pillars).toEqual(gregorian!.pillars);
    expect(hashOf(lunar)).toBe(hashOf(gregorian));
  });

});

describe("负夏令时（author_guidance: AstroZi, 2026-11-09，#63 裁定 2）", () => {
  const dublinWinter = {
    year: 2024,
    month: 1,
    day: 15,
    hour: 12,
    minute: 0,
    second: 0,
    gender: "male" as const,
    timezone: "Europe/Dublin",
    dayBoundaryRule: "zi-hour-23" as const,
  };

  it("真太阳时档放宽：UTC 取时区库总偏移，按太阳钟面排日柱、时柱", async () => {
    const result = await new BasicChartCalculator().calculateBasicChart({
      ...dublinWinter,
      trueSolarTimePolicy: "longitude-corrected",
      longitude: -6.26,
    });
    expect(result.trueSolarTime).toEqual({
      longitude: -6.26,
      longitudeOffsetSeconds: -1502,
      equationOfTimeSeconds: null,
      solarTime: { year: 2024, month: 1, day: 15, hour: 11, minute: 34, second: 58 },
    });
  });
});

it("runs fixed offsets without initialization and initializes IANA once per module", () => {
  // Run without the suite's IANA preload.
  const child = Bun.spawnSync([process.execPath, "-e", `
    import assert from "node:assert/strict";
    import { ChartUtils } from "@iching/bazi";
    import { initTimezoneData } from "@iching/core/time";
    const clock = { year: 2000, month: 3, day: 7, hour: 12, gender: "male",
      trueSolarTimePolicy: "none", dayBoundaryRule: "zi-hour-23" };
    const fixed = await ChartUtils.calculateFullChart({ ...clock, utcOffsetMinutes: 345, standardOffsetMinutes: 345 });
    assert.equal(fixed.birthInstant.utcMillis, Date.UTC(2000, 2, 7, 6, 15));
    const input = { ...clock, timezone: "Asia/Shanghai" };
    for (const calculate of [ChartUtils.calculateFullChart, ChartUtils.calculateFourPillarsOnly]) {
      await assert.rejects(calculate(input), { code: "TIMEZONE_DATA_NOT_INITIALIZED" });
    }
    const { default: tzdata } = await import("tzdata/timezone-data.json");
    initTimezoneData(tzdata);
    initTimezoneData({});
    const iana = await ChartUtils.calculateFullChart(input);
    assert.equal(iana.birthInstant.utcMillis, Date.UTC(2000, 2, 7, 4));
  `], { cwd: import.meta.dirname });
  expect(child.stderr.toString()).toBe("");
  expect(child.exitCode).toBe(0);
});
