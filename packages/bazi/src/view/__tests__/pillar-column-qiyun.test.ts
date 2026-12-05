/**
 * 自 AstroZi `packages/shared/src/domain/bazi/iching-paipan/__tests__/pillar-column-qiyun.test.ts` 改写（地基方案阶段 2）：
 * 去掉神煞清洗与词汇表覆盖（应用内容）；星运、旺衰经列构造器验证。
 */
import { describe, expect, it } from "vitest";
import { BRANCHES, type BranchName, STEMS, type StemName } from "@iching/core";
import { fourPillarsToChartSnapshot } from "../../snapshot/chart-snapshot.ts";
import {
	BAZI_PAIPAN_EMPTY_COLUMN,
	columnContextOf,
	columnOfGanZhi,
	columnOfSnapshot,
} from "../pillar-column.ts";
import { buildQiyun, type QiyunTiming } from "../qiyun.ts";
import { PAIPAN_PLACEHOLDER } from "../types.ts";

const STAGES = ["长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养"];

/** 与地支同阴阳的天干，凑成一个合法干支。 */
function pairOf(branch: BranchName) {
	return { stem: STEMS[BRANCHES.indexOf(branch) % 10]!, branch };
}

function stagesOver(dayMaster: StemName, branches: string): string[] {
	const context = columnContextOf(dayMaster, "寅");
	return [...branches].map(
		(branch) => columnOfGanZhi(context, pairOf(branch as BranchName)).lifeStage,
	);
}

function strengthOf(stem: StemName, branch: BranchName, monthBranch: BranchName): string {
	return columnOfGanZhi(columnContextOf("甲", monthBranch), { stem, branch }).strength;
}

describe("Given a day master When 星运 (十二长生) is read across the 12 branches", () => {
	it("Then yang 甲 starts 长生 at 亥 and runs forward", () => {
		expect(stagesOver("甲", "亥子丑寅卯辰巳午未申酉戌")).toEqual(STAGES);
	});

	it("Then yin 辛 starts 长生 at 子 and runs backward", () => {
		expect(stagesOver("辛", "子亥戌酉申未午巳辰卯寅丑")).toEqual(STAGES);
	});

	it("Then 戊 follows 丙 (寅 forward) and 己 follows 丁 (酉 backward)", () => {
		expect(stagesOver("戊", "寅卯辰巳午未申酉戌亥子丑")).toEqual(STAGES);
		expect(stagesOver("己", "酉申未午巳辰卯寅丑子亥戌")).toEqual(STAGES);
	});
});

describe("Given a natal 月令 When 旺衰 (旺相休囚死) is read for a column's stem", () => {
	it("Then in a 子 month water is 旺, wood 相, metal 休, earth 囚, fire 死", () => {
		const states = (["壬", "甲", "庚", "戊", "丙"] as const).map((stem) =>
			strengthOf(stem, "子", "子"),
		);
		expect(states).toEqual(["旺", "相", "休", "囚", "死"]);
	});

	it("Then 甲 across the 12 month branches follows the season", () => {
		const byMonth = [..."寅卯巳午申酉亥子辰戌丑未"].map((month) =>
			strengthOf("甲", "子", month as BranchName),
		);
		expect(byMonth.join("")).toBe("旺旺休休死死相相囚囚囚囚");
	});
});

describe("Given a column When it is built", () => {
	it("Then 庚午 against day master 庚 in a 巳 month carries every cell", () => {
		const column = columnOfGanZhi(columnContextOf("庚", "巳"), { stem: "庚", branch: "午" });
		expect(column).toEqual({
			stem: "庚",
			branch: "午",
			stemElement: "金",
			branchElement: "火",
			mainStar: "比肩",
			hiddenStems: [
				{ stem: "丁", tenGod: "正官", element: "火" },
				{ stem: "己", tenGod: "正印", element: "土" },
			],
			lifeStage: "沐浴",
			strength: "死",
			naYin: "路旁土",
		});
	});

	it("Then a snapshot column and a computed column for the same 干支 agree, and the day pillar says 日主", () => {
		const pillar = (stem: StemName, branch: BranchName) => ({
			stem,
			branch,
			ganZhi: `${stem}${branch}`,
		});
		const snapshot = fourPillarsToChartSnapshot(
			{
				year: pillar("庚", "午"),
				month: pillar("辛", "巳"),
				day: pillar("庚", "辰"),
				hour: pillar("丙", "子"),
				dayMaster: "庚",
			},
			{
				calendar: "gregorian",
				utcOffsetMinutes: 480,
				standardOffsetMinutes: 480,
				trueSolarTimePolicy: "none",
				dayBoundaryRule: "zi-hour-23",
				qiyunMethod: "tyme4ts-child-limit",
			},
		);
		const context = columnContextOf("庚", "巳");
		const [year, , day] = snapshot.pillars;
		expect(columnOfSnapshot(context, year!.stem, year!.branch)).toEqual(
			columnOfGanZhi(context, { stem: "庚", branch: "午" }),
		);
		const dayColumn = columnOfSnapshot(context, day!.stem, day!.branch, "日主");
		expect([dayColumn.mainStar, dayColumn.naYin]).toEqual(["日主", "白蜡金"]);
	});

	it("Then the column before 起运 is all placeholders with no hidden stems", () => {
		expect(BAZI_PAIPAN_EMPTY_COLUMN).toEqual({
			stem: PAIPAN_PLACEHOLDER,
			branch: PAIPAN_PLACEHOLDER,
			stemElement: null,
			branchElement: null,
			mainStar: PAIPAN_PLACEHOLDER,
			hiddenStems: [],
			lifeStage: PAIPAN_PLACEHOLDER,
			strength: PAIPAN_PLACEHOLDER,
			naYin: PAIPAN_PLACEHOLDER,
		});
	});
});

const INVALID_QIYUN: readonly { label: string; timing: QiyunTiming; pattern: RegExp }[] = [
	{
		label: "NaN startDateYear",
		timing: { startAge: 3, startMonth: 4, startDateYear: Number.NaN, startDateMonth: 8 },
		pattern: /startDateYear/,
	},
	{
		label: "fractional startDateYear",
		timing: { startAge: 5, startMonth: 0, startDateYear: 2029.4, startDateMonth: 1 },
		pattern: /startDateYear/,
	},
	{
		label: "infinite startDateYear",
		timing: {
			startAge: 3,
			startMonth: 4,
			startDateYear: Number.POSITIVE_INFINITY,
			startDateMonth: 8,
		},
		pattern: /startDateYear/,
	},
	{
		label: "unsafe startDateYear",
		timing: {
			startAge: 3,
			startMonth: 4,
			startDateYear: Number.MAX_SAFE_INTEGER + 1,
			startDateMonth: 8,
		},
		pattern: /startDateYear/,
	},
	{
		label: "fractional startDateMonth",
		timing: { startAge: 5, startMonth: 0, startDateYear: 2029, startDateMonth: 0.6 },
		pattern: /startDateMonth/,
	},
	{
		label: "zero startDateMonth",
		timing: { startAge: 3, startMonth: 4, startDateYear: 1993, startDateMonth: 0 },
		pattern: /startDateMonth/,
	},
	{
		label: "startDateMonth 13",
		timing: { startAge: 3, startMonth: 4, startDateYear: 1993, startDateMonth: 13 },
		pattern: /startDateMonth/,
	},
	{
		label: "fractional startAge",
		timing: { startAge: 3.4, startMonth: 4, startDateYear: 1993, startDateMonth: 8 },
		pattern: /startAge/,
	},
	{
		label: "negative startAge",
		timing: { startAge: -1, startMonth: 4, startDateYear: 1993, startDateMonth: 8 },
		pattern: /startAge/,
	},
	{
		label: "startMonth 12",
		timing: { startAge: 3, startMonth: 12, startDateYear: 1993, startDateMonth: 8 },
		pattern: /startMonth/,
	},
	{
		label: "fractional startMonth",
		timing: { startAge: 3, startMonth: 2.5, startDateYear: 1993, startDateMonth: 8 },
		pattern: /startMonth/,
	},
];

describe("Given 起运 timing When the 起运 row is built", () => {
	it("Then the cells read 7岁2个月 and 逢7字年8月换大运", () => {
		expect(
			buildQiyun({ startAge: 7, startMonth: 2, startDateYear: 1997, startDateMonth: 8 }),
		).toEqual({
			years: 7,
			months: 2,
			changeYearDigit: 7,
			changeMonth: 8,
			ageText: "7岁2个月",
			changeText: "逢7字年8月换大运",
		});
	});

	for (const { label, timing, pattern } of INVALID_QIYUN) {
		it(`Then ${label} is refused instead of rounded`, () => {
			expect(() => buildQiyun(timing)).toThrow(pattern);
		});
	}
});
