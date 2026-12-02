/**
 * ChartSnapshot —— 可复算的排盘事实快照 (L0 输出面)。
 *
 * 设计前提：
 * 1. **计算约定必须显式。** 历法、时区、真太阳时策略、换日规则、起运法都是快照的
 *    一等字段，由调用方声明；本模块不从 `BasicChartResult` 反推、不填默认值。
 *    两个快照只有在 `calculationConventions` 相同时才可比。
 * 2. **每个干支出现位置有稳定 id。** `year.stem`、`day.branch`、
 *    `month.branch.hidden.0`、`dayun.3.stem`…… 求值层引用位置而不是引用字面值，
 *    同一个字在不同柱上不会被合并。
 * 3. **两种输入等价。** `inputKind: "birth"` 带出生时刻，`inputKind: "four-pillars"`
 *    直接给四柱、不需要也不允许出生日期。
 * 4. **不含流派判定。** 身强身弱、格局、用神、力量打分都不在这里；那是 school 节点
 *    (L4) 的事。这里只放"谁在哪个位置、藏了什么、十神是什么、根在哪"。
 */

import { BRANCH_ELEMENTS, STEM_ELEMENTS, type BranchName, type ElementName, type StemName } from "@iching/core";
import { STEMS, BRANCHES, ELEMENTS, calculationConventionsSchema, type CalculationConventions } from "@iching/core";
import { z } from "zod/v3";
import { BRANCH_HIDDEN_STEMS, TEN_GOD_RELATIONSHIPS } from "../chart/constants.ts";
import type { BasicChartResult, FourPillars, StemBranchPair } from "../chart/types.ts";
import type { TenGodType } from "../core-types.ts";
import { wallClockAt } from "@iching/core/time";

export const CHART_SNAPSHOT_SCHEMA_VERSION = 1;

// ===== 基础枚举 =====

export const stemNameSchema = z.enum(STEMS as [StemName, ...StemName[]]);
export const branchNameSchema = z.enum(BRANCHES as [BranchName, ...BranchName[]]);
export const elementNameSchema = z.enum(ELEMENTS as [ElementName, ...ElementName[]]);
export const tenGodTypeSchema = z.enum([
  "比肩",
  "劫财",
  "食神",
  "伤官",
  "偏财",
  "正财",
  "七杀",
  "正官",
  "偏印",
  "正印",
]);
export const pillarKeySchema = z.enum(["year", "month", "day", "hour"]);
export const hiddenStemRoleSchema = z.enum(["primary", "secondary", "tertiary"]);

/**
 * occurrence id：`<slot>.<stem|branch>[.hidden.<n>]`
 * slot = year | month | day | hour | dayun.<期数,1 起> | annual
 */
export const occurrenceIdSchema = z
  .string()
  .regex(
    /^(?:year|month|day|hour|annual|dayun\.[1-9][0-9]*)\.(?:stem|branch)(?:\.hidden\.[0-9]+)?$/,
    "occurrenceId must look like 'day.branch' or 'month.branch.hidden.0'",
  );

// ===== 柱 / 藏干 / 根 =====

export const hiddenStemOccurrenceSchema = z
  .object({
    occurrenceId: occurrenceIdSchema,
    stem: stemNameSchema,
    element: elementNameSchema,
    role: hiddenStemRoleSchema,
    tenGod: tenGodTypeSchema,
  })
  .strict();

export const stemOccurrenceSchema = z
  .object({
    occurrenceId: occurrenceIdSchema,
    stem: stemNameSchema,
    element: elementNameSchema,
    tenGod: tenGodTypeSchema,
  })
  .strict();

export const branchOccurrenceSchema = z
  .object({
    occurrenceId: occurrenceIdSchema,
    branch: branchNameSchema,
    element: elementNameSchema,
    hiddenStems: z.array(hiddenStemOccurrenceSchema),
  })
  .strict();

export const pillarSnapshotSchema = z
  .object({
    pillar: pillarKeySchema,
    stem: stemOccurrenceSchema,
    branch: branchOccurrenceSchema,
  })
  .strict();

/** 一个天干的通根：它在哪些藏干位置见到同五行。 */
export const rootSnapshotSchema = z
  .object({
    /** 被考察的天干位置，例如 `day.stem`。 */
    stemOccurrenceId: occurrenceIdSchema,
    stem: stemNameSchema,
    element: elementNameSchema,
    rootedIn: z.array(
      z
        .object({
          branchOccurrenceId: occurrenceIdSchema,
          hiddenStemOccurrenceId: occurrenceIdSchema,
          branch: branchNameSchema,
          hiddenStem: stemNameSchema,
          role: hiddenStemRoleSchema,
          /** 藏干与天干是同一个字（本气透干），而不只是同五行。 */
          sameStem: z.boolean(),
        })
        .strict(),
    ),
  })
  .strict();

// ===== 岁运输入 =====

export const dayunSnapshotSchema = z
  .object({
    /** 第几步大运，1 起。 */
    index: z.number().int().positive(),
    startAge: z.number(),
    endAge: z.number(),
    stem: stemOccurrenceSchema,
    branch: branchOccurrenceSchema,
  })
  .strict();

export const annualPillarSnapshotSchema = z
  .object({
    year: z.number().int(),
    stem: stemOccurrenceSchema,
    branch: branchOccurrenceSchema,
  })
  .strict();

export const luckInputSnapshotSchema = z
  .object({
    direction: z.enum(["forward", "backward"]),
    /** 起运虚岁（整数），与 `startAgeExact` 同源。 */
    startAge: z.number(),
    startAgeExact: z.number().nullable(),
    dayun: z.array(dayunSnapshotSchema),
    /** 流年只有调用方显式给出时才有；投影自 `BasicChartResult` 时恒为 null。 */
    annual: annualPillarSnapshotSchema.nullable(),
  })
  .strict();

// ===== 出生输入 =====

export const birthInputSnapshotSchema = z
  .object({
    year: z.number().int(),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    second: z.number().int().min(0).max(59),
    gender: z.enum(["male", "female"]),
  })
  .strict();

/** 一个钟面读数（年月日时分秒），不带时区含义。 */
export const wallClockSnapshotSchema = z
  .object({
    year: z.number().int(),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    second: z.number().int().min(0).max(59),
  })
  .strict();

/**
 * 夏令时标签：只在 `none` 档、钟点扣了夏令时的时候出现（`author_guidance: AstroZi, 2026-11-08`，
 * Q3「要扣，并且要标签夏令时」）。`clockTime` 是用户填的钟点，`standardTime` 是扣后的
 * 出生地标准时间，日柱、时柱按它取。真太阳时两档改记 `trueSolarTime`。
 */
export const daylightSavingSnapshotSchema = z
  .object({
    clockTime: wallClockSnapshotSchema,
    standardTime: wallClockSnapshotSchema,
    deductedMinutes: z.number().positive(),
  })
  .strict();

/**
 * 真太阳时换算：真太阳时两档的出生快照必有，`none` 档和四柱输入没有（`author_guidance: AstroZi, 2026-11-09`，
 * #63 裁定 3，https://github.com/Ancienttwo/fortune-algo/issues/63#issuecomment-6731954492）。`clockTime` 是用户填的钟点，`utcTime` 是它在时区库里对应的真实时刻（夏令时已在总偏移里扣掉），
 * 日柱、时柱按 `utcTime` 加两项修正后的钟面取。修正只存整数秒；`longitude-corrected` 档均时差为 null。
 */
export const trueSolarTimeSnapshotSchema = z
  .object({
    clockTime: wallClockSnapshotSchema,
    utcTime: wallClockSnapshotSchema,
    longitude: z.number().min(-180).max(180),
    longitudeOffsetSeconds: z.number().int(),
    equationOfTimeSeconds: z.number().int().nullable(),
  })
  .strict();

// ===== 快照 =====

export const chartSnapshotSchema = z
  .object({
    schemaVersion: z.literal(CHART_SNAPSHOT_SCHEMA_VERSION),
    calculationConventions: calculationConventionsSchema,
    inputKind: z.enum(["birth", "four-pillars"]),
    /** `inputKind: "four-pillars"` 时必须为 null：四柱输入不携带出生时刻。 */
    birthInput: birthInputSnapshotSchema.nullable(),
    /** 仅四柱盘可独立携带性别（author_guidance: AstroZi, 2026-11-09「三件照建議」）。 */
    gender: birthInputSnapshotSchema.shape.gender.optional(),
    daylightSaving: daylightSavingSnapshotSchema.optional(),
    trueSolarTime: trueSolarTimeSnapshotSchema.optional(),
    dayMaster: stemNameSchema,
    pillars: z.array(pillarSnapshotSchema).length(4),
    roots: z.array(rootSnapshotSchema).length(4),
    luck: luckInputSnapshotSchema.nullable(),
  })
  .strict()
  .superRefine((snapshot, ctx) => {
    if (snapshot.birthInput !== null && "gender" in snapshot) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["gender"],
        message: "a birth snapshot must carry gender only in birthInput",
      });
    }
    if (snapshot.inputKind === "four-pillars" && snapshot.birthInput !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["birthInput"],
        message: "a four-pillars snapshot must not carry a birth date",
      });
    }
    if (snapshot.inputKind === "birth" && snapshot.birthInput === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["birthInput"],
        message: "a birth snapshot must carry its birth input",
      });
    }
    const policy = snapshot.calculationConventions.trueSolarTimePolicy;
    const solar = snapshot.inputKind === "birth" && policy !== "none";
    if (solar !== (snapshot.trueSolarTime !== undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["trueSolarTime"],
        message: "a birth snapshot carries trueSolarTime exactly when its trueSolarTimePolicy is not none",
      });
    }
    if (solar && snapshot.daylightSaving !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["daylightSaving"],
        message: "a true-solar-time snapshot records its conversion in trueSolarTime, not daylightSaving",
      });
    }
    if (
      snapshot.trueSolarTime !== undefined &&
      (snapshot.trueSolarTime.equationOfTimeSeconds === null) !== (policy === "longitude-corrected")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["trueSolarTime", "equationOfTimeSeconds"],
        message: "equationOfTimeSeconds is null exactly under longitude-corrected",
      });
    }
  });

export type ChartSnapshot = z.infer<typeof chartSnapshotSchema>;
export type PillarSnapshot = z.infer<typeof pillarSnapshotSchema>;
export type RootSnapshot = z.infer<typeof rootSnapshotSchema>;
export type LuckInputSnapshot = z.infer<typeof luckInputSnapshotSchema>;

// ===== 投影 =====

const PILLAR_KEYS = ["year", "month", "day", "hour"] as const;
type PillarKey = (typeof PILLAR_KEYS)[number];

/**
 * 十神只读 `chart/constants.ts` 的 `TEN_GOD_RELATIONSHIPS`，不另立一张表；查不到就抛错，不兜底成比肩。
 * 快照之外要十神的地方（排盘 view 的流年列）也从这里取。
 */
export function tenGodOf(dayMaster: StemName, target: StemName): TenGodType {
  const tenGod = TEN_GOD_RELATIONSHIPS[`${dayMaster}${target}`];
  if (tenGod === undefined) {
    throw new Error(`TEN_GOD_RELATIONSHIPS has no entry for ${dayMaster}${target}`);
  }
  return tenGod;
}

function buildStemOccurrence(
  slot: string,
  stem: StemName,
  dayMaster: StemName,
): z.infer<typeof stemOccurrenceSchema> {
  return {
    occurrenceId: `${slot}.stem`,
    stem,
    element: STEM_ELEMENTS[stem],
    tenGod: tenGodOf(dayMaster, stem),
  };
}

function buildBranchOccurrence(
  slot: string,
  branch: BranchName,
  dayMaster: StemName,
): z.infer<typeof branchOccurrenceSchema> {
  const branchOccurrenceId = `${slot}.branch`;
  return {
    occurrenceId: branchOccurrenceId,
    branch,
    element: BRANCH_ELEMENTS[branch],
    hiddenStems: BRANCH_HIDDEN_STEMS[branch].map((hidden, index) => ({
      occurrenceId: `${branchOccurrenceId}.hidden.${index}`,
      stem: hidden.stem,
      element: hidden.element,
      role: hidden.type,
      tenGod: tenGodOf(dayMaster, hidden.stem),
    })),
  };
}

function buildPillars(fourPillars: Pick<FourPillars, "year" | "month" | "day" | "hour">, dayMaster: StemName): PillarSnapshot[] {
  return PILLAR_KEYS.map((key) => {
    const pair: StemBranchPair = fourPillars[key];
    return {
      pillar: key satisfies PillarKey,
      stem: buildStemOccurrence(key, pair.stem, dayMaster),
      branch: buildBranchOccurrence(key, pair.branch, dayMaster),
    };
  });
}

/** 根气：天干在四柱地支藏干中见同五行的位置。同五行即为根，同字另标 `sameStem`。 */
function buildRoots(pillars: PillarSnapshot[]): RootSnapshot[] {
  return pillars.map((pillar) => {
    const element: ElementName = pillar.stem.element;
    const rootedIn = pillars.flatMap((candidate) =>
      candidate.branch.hiddenStems
        .filter((hidden) => hidden.element === element)
        .map((hidden) => ({
          branchOccurrenceId: candidate.branch.occurrenceId,
          hiddenStemOccurrenceId: hidden.occurrenceId,
          branch: candidate.branch.branch,
          hiddenStem: hidden.stem,
          role: hidden.role,
          sameStem: hidden.stem === pillar.stem.stem,
        })),
    );
    return {
      stemOccurrenceId: pillar.stem.occurrenceId,
      stem: pillar.stem.stem,
      element,
      rootedIn,
    };
  });
}

function buildLuck(result: BasicChartResult, dayMaster: StemName): LuckInputSnapshot | null {
  const majorPeriods = result.majorPeriods;
  if (!majorPeriods) return null;
  return {
    direction: majorPeriods.direction,
    startAge: majorPeriods.startAge,
    startAgeExact: majorPeriods.startAgeExact ?? null,
    dayun: majorPeriods.periods.map((period) => ({
      index: period.period,
      startAge: period.startAge,
      endAge: period.endAge,
      stem: buildStemOccurrence(`dayun.${period.period}`, period.stem, dayMaster),
      branch: buildBranchOccurrence(`dayun.${period.period}`, period.branch, dayMaster),
    })),
    annual: null,
  };
}

const CHECKED_CONVENTIONS = [
  "timezone", "utcOffsetMinutes", "standardOffsetMinutes", "trueSolarTimePolicy", "dayBoundaryRule",
] as const;
type CheckedConvention = (typeof CHECKED_CONVENTIONS)[number];

export class ChartSnapshotError extends Error {
  constructor(
    readonly code: "SNAPSHOT_CONVENTIONS_MISMATCH",
    message: string,
    readonly details: { field: CheckedConvention; declared: string | number | undefined; computed: string | number | undefined }[],
  ) {
    super(message);
    this.name = "ChartSnapshotError";
  }
}

/**
 * 从 `BasicChartResult` 投影出生输入的快照。
 *
 * `conventions` 必须由调用方显式声明：本函数不会从 `result.options` 或 `result.input`
 * 推断历法/出生时区/真太阳时策略/换日规则/起运法。声明的时区或偏移、真太阳时策略、换日规则与排盘输入
 * 不一致时抛 `SNAPSHOT_CONVENTIONS_MISMATCH`：快照不能标着一种约定、装着另一种
 * 约定算出的盘，也不替调用方改写。其余两项排盘输入里没有对应字段，由宿主对照已实现约定把守。
 */
export function toChartSnapshot(
  result: BasicChartResult,
  conventions: CalculationConventions,
): ChartSnapshot {
  const mismatches = CHECKED_CONVENTIONS
    .filter((field) => conventions[field] !== result.input[field])
    .map((field) => ({ field, declared: conventions[field], computed: result.input[field] }));
  if (mismatches.length > 0) {
    throw new ChartSnapshotError(
      "SNAPSHOT_CONVENTIONS_MISMATCH",
      `声明的计算约定与排盘输入不一致：${mismatches
        .map(({ field, declared, computed }) => `${field} 声明 ${declared}，排盘按 ${computed}`)
        .join("；")}`,
      mismatches,
    );
  }
  const dayMaster = result.fourPillars.dayMaster;
  const pillars = buildPillars(result.fourPillars, dayMaster);
  const clockTime = {
    year: result.input.year,
    month: result.input.month,
    day: result.input.day,
    hour: result.input.hour,
    minute: result.input.minute ?? 0,
    second: result.input.second ?? 0,
  };
  const { deductedDstMinutes, standardTime, utcMillis } = result.birthInstant;
  const { trueSolarTime } = result;
  return chartSnapshotSchema.parse({
    schemaVersion: CHART_SNAPSHOT_SCHEMA_VERSION,
    calculationConventions: conventions,
    inputKind: "birth",
    birthInput: { ...clockTime, gender: result.input.gender },
    ...(trueSolarTime === null
      ? deductedDstMinutes > 0
        ? { daylightSaving: { clockTime, standardTime, deductedMinutes: deductedDstMinutes } }
        : {}
      : {
          trueSolarTime: {
            clockTime,
            utcTime: wallClockAt(utcMillis),
            longitude: trueSolarTime.longitude,
            longitudeOffsetSeconds: trueSolarTime.longitudeOffsetSeconds,
            equationOfTimeSeconds: trueSolarTime.equationOfTimeSeconds,
          },
        }),
    dayMaster,
    pillars,
    roots: buildRoots(pillars),
    luck: buildLuck(result, dayMaster),
  } satisfies ChartSnapshot);
}

/**
 * 从显式四柱投影快照，不需要出生日期；性别可选且仅写在四柱快照的 `gender`。
 * 不给性别时不写字段，保留既有快照字节与 chartHash。
 *
 * `BasicChartCalculator` 今天只接受 `year/month/day/hour` 的出生输入，没有
 * "只给四柱" 的入口；四柱输入因此直接从 `FourPillars` 构造，绕开排盘器。
 * 岁运不可从四柱推出（起运依赖出生时刻与节气距离），故 `luck` 恒为 null；
 * 需要岁运时由调用方在 `inputKind: "birth"` 一侧取。
 */
export function fourPillarsToChartSnapshot(
  fourPillars: Pick<FourPillars, "year" | "month" | "day" | "hour" | "dayMaster">,
  conventions: CalculationConventions,
  gender?: ChartSnapshot["gender"],
): ChartSnapshot {
  const dayMaster = fourPillars.dayMaster;
  const pillars = buildPillars(fourPillars, dayMaster);
  return chartSnapshotSchema.parse({
    schemaVersion: CHART_SNAPSHOT_SCHEMA_VERSION,
    calculationConventions: conventions,
    inputKind: "four-pillars",
    birthInput: null,
    ...(gender === undefined ? {} : { gender }),
    dayMaster,
    pillars,
    roots: buildRoots(pillars),
    luck: null,
  } satisfies ChartSnapshot);
}
