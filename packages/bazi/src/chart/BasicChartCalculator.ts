/**
 * 基础排盘计算器
 * 整合四柱、十神、大运、纳音等模块的主计算器
 */

import {
	assertGregorianChartInput,
	buildChartTimeContext,
	toSolarDate,
} from "./chartTimeContext.ts";
import { BirthInputError } from "@iching/core/time";
import { CHART_ALGORITHM_VERSION, DEFAULT_CHART_OPTIONS } from "./constants.ts";
import { FourPillarsCalculator } from "./FourPillarsCalculator.ts";
import { validateChartCalculationInput } from "./inputValidation.ts";
import { MajorPeriodCalculator } from "./MajorPeriodCalculator.ts";
import { NaYinCalculator } from "./NaYinCalculator.ts";
import { TenGodCalculator } from "./TenGodCalculator.ts";
import {
	type BasicChartResult,
	ChartCalculationError,
	type ChartCalculationInput,
	type ChartCalculationOptions,
	type ChartTimeContext,
	type MajorPeriodCalculation,
	type NaYinInfo,
	type PerformanceMetrics,
} from "./types.ts";

type ResolvedChartCalculationOptions = Required<Omit<ChartCalculationOptions, "asOfContext">> &
	Pick<ChartCalculationOptions, "asOfContext">;

export class BasicChartCalculator {
	private readonly fourPillarsCalculator: FourPillarsCalculator;
	private readonly tenGodCalculator: TenGodCalculator;
	private readonly majorPeriodCalculator: MajorPeriodCalculator;
	private readonly naYinCalculator: NaYinCalculator;

	constructor() {
		this.fourPillarsCalculator = new FourPillarsCalculator();
		this.tenGodCalculator = new TenGodCalculator();
		this.majorPeriodCalculator = new MajorPeriodCalculator();
		this.naYinCalculator = new NaYinCalculator();
	}

	async calculateBasicChart(
		input: ChartCalculationInput,
		options: ChartCalculationOptions = {},
	): Promise<BasicChartResult> {
		assertGregorianChartInput(input);
		const startTime = performance.now();
		const finalOptions: ResolvedChartCalculationOptions = {
			...DEFAULT_CHART_OPTIONS,
			...options,
		};

		if (finalOptions.validateInput) {
			const validation = validateChartCalculationInput(input);
			if (!validation.isValid) {
				throw new ChartCalculationError(
					`输入验证失败: ${validation.errors.join(", ")}`,
					"INVALID_INPUT",
					input,
				);
			}
		}

		try {
			const metrics: PerformanceMetrics = {
				fourPillarsTime: 0,
				tenGodsTime: 0,
				majorPeriodsTime: 0,
				naYinTime: 0,
				totalTime: 0,
			};
			const timeContext = buildChartTimeContext(input, finalOptions.asOfContext);
			const fourPillarsStart = performance.now();
			const fourPillars = await this.fourPillarsCalculator.calculateFourPillars(input, timeContext);
			metrics.fourPillarsTime = performance.now() - fourPillarsStart;

			const tenGodAnalysis = finalOptions.includeTenGods
				? await this.calculateTenGodAnalysis(fourPillars, metrics)
				: this.createDisabledTenGodAnalysis(fourPillars.dayMaster);

			const naYin = finalOptions.includeNaYin
				? await this.calculateNaYin(fourPillars, metrics)
				: undefined;

			const majorPeriods = finalOptions.includeMajorPeriods
				? await this.calculateMajorPeriods(input, fourPillars, finalOptions, timeContext, metrics)
				: undefined;

			const qiyunDetail = this.buildQiyunDetail(majorPeriods);
			metrics.totalTime = performance.now() - startTime;

			return {
				input,
				fourPillars,
				naYin,
				tenGodAnalysis,
				majorPeriods,
				qiyunDetail,
				birthInstant: timeContext.birthInstant,
				trueSolarTime: timeContext.trueSolarTime,
				solarDate: toSolarDate(timeContext),
				calculationTime: metrics.totalTime,
				algorithm: CHART_ALGORITHM_VERSION,
				options: finalOptions,
			};
		} catch (error) {
			// 时区换算和经度的具名错误（时区不支持、钟点不存在或重复、负夏令时、经度）原样交给宿主。
			if (error instanceof BirthInputError) throw error;
			throw new ChartCalculationError(
				`基础排盘计算失败: ${error instanceof Error ? error.message : "未知错误"}`,
				"BASIC_CHART_CALCULATION_ERROR",
				{ input, options },
			);
		}
	}

	async calculateFourPillarsOnly(input: ChartCalculationInput): Promise<{
		fourPillars: BasicChartResult["fourPillars"];
		calculationTime: number;
	}> {
		const startTime = performance.now();
		const fourPillars = await this.fourPillarsCalculator.calculateFourPillars(input);
		return {
			fourPillars,
			calculationTime: performance.now() - startTime,
		};
	}

	private async calculateTenGodAnalysis(
		fourPillars: BasicChartResult["fourPillars"],
		metrics: PerformanceMetrics,
	): Promise<BasicChartResult["tenGodAnalysis"]> {
		const start = performance.now();
		const result = await this.tenGodCalculator.calculateTenGods(fourPillars);
		metrics.tenGodsTime = performance.now() - start;
		return result;
	}

	private createDisabledTenGodAnalysis(
		dayMaster: BasicChartResult["fourPillars"]["dayMaster"],
	): BasicChartResult["tenGodAnalysis"] {
		return {
			dayMaster,
			relationships: [],
			summary: {
				visible: [],
				hidden: [],
				count: {
					比肩: 0,
					劫财: 0,
					食神: 0,
					伤官: 0,
					偏财: 0,
					正财: 0,
					七杀: 0,
					正官: 0,
					偏印: 0,
					正印: 0,
				},
			},
		};
	}

	private async calculateNaYin(
		fourPillars: BasicChartResult["fourPillars"],
		metrics: PerformanceMetrics,
	): Promise<NaYinInfo> {
		const start = performance.now();
		const result = await this.naYinCalculator.calculateNaYin(fourPillars);
		metrics.naYinTime = performance.now() - start;
		return result;
	}

	private async calculateMajorPeriods(
		input: ChartCalculationInput,
		fourPillars: BasicChartResult["fourPillars"],
		options: ResolvedChartCalculationOptions,
		timeContext: ChartTimeContext,
		metrics: PerformanceMetrics,
	): Promise<MajorPeriodCalculation> {
		const start = performance.now();
		const result = await this.majorPeriodCalculator.calculateMajorPeriods(
			fourPillars,
			input,
			options.majorPeriodCount,
			timeContext,
		);
		metrics.majorPeriodsTime = performance.now() - start;
		return result;
	}

	private buildQiyunDetail(majorPeriods?: MajorPeriodCalculation) {
		if (!majorPeriods) {
			return undefined;
		}

		return {
			years: majorPeriods.startAge,
			months: majorPeriods.startMonth ?? 0,
			days: majorPeriods.startDay,
			hours: majorPeriods.startAgeDetail?.hours,
			minutes: majorPeriods.startAgeDetail?.minutes,
			endYear: majorPeriods.startDate?.year,
			endMonth: majorPeriods.startDate?.month,
		};
	}
}
