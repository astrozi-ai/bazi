/**
 * 神煞目录（#442）：每条有出处或标 contested / unresolved；无出处的不进默认查询。
 * 三命通会出处逐条核对原文摘句（docs/sources/sanming-tonghui，作者 2026-12-01 附件）。
 */
import { BRANCHES, STEMS, SOURCE_DOCUMENT, type BranchName, type StemName } from "@iching/core";
import { describe, expect, test } from "vitest";
import {
	getLuPosition,
	getYangRenPosition,
	getYinRenPosition,
} from "../relations/branch-relations.ts";
import { tables } from "../index.ts";
import {
	SHEN_SHA_CATALOG,
	SHEN_SHA_DROPPED,
	SHEN_SHA_LUCK_ONLY,
	SHEN_SHA_NEEDS_GENDER,
	defaultMethodsOf,
	getShenShaEntry,
	getShenShaHits,
	getShenShaHitsByMethod,
	hasShenSha,
	type ShenShaChart,
	type ShenShaPillar,
	WIKI_DOCUMENTS,
	WIKI_EXCERPT_OF,
	WIKI_EXCERPTS,
} from "./shensha.ts";

const ALL_STEMS = STEMS as readonly StemName[];
const ALL_BRANCHES = BRANCHES as readonly BranchName[];
const SMTH_DOCUMENT = "《三命通会》（作者 2026-12-01 附件全文，按卷章拆分）";

function chart(text: string, gender?: "male" | "female"): ShenShaChart {
	const [Y, M, D, H] = text
		.split(" ")
		.map((pair) => ({ stem: pair[0] as StemName, branch: pair[1] as BranchName }));
	return { Y: Y!, M: M!, D: D!, H: H!, ...(gender === undefined ? {} : { gender }) };
}

function positions(name: string, methodId: string, c: ShenShaChart): ShenShaPillar[] {
	return getShenShaHitsByMethod(name, methodId, c).map((hit) => hit.pos);
}

/** #442 列出的 AstroZi 旧表神煞清单（待核对，不是出处）。 */
const ASTROZI_CHECKLIST = [
	"天乙贵人",
	"太极贵人",
	"天德贵人",
	"天德合",
	"月德贵人",
	"月德合",
	"文昌贵人",
	"国印贵人",
	"学堂",
	"词馆",
	"禄神",
	"羊刃",
	"驿马",
	"华盖",
	"将星",
	"咸池",
	"红鸾",
	"天喜",
	"红艳",
	"金舆",
	"劫煞",
	"灾煞",
	"亡神",
	"孤辰",
	"寡宿",
	"元辰",
	"白虎",
	"天罗",
	"地网",
	"十恶大败",
	"沐浴",
	"三奇",
	"绝夫罡",
	"绝妻罡",
];

describe("目录完整性", () => {
	test("Given #442 待核对清单 When 查目录 Then 每一条都登记了状态，归岁运的白虎和 #489 拿掉的除外", () => {
		for (const name of [
			...ASTROZI_CHECKLIST,
			"阴刃",
			"桃花",
			"魁罡",
			"天赦",
			"德秀（德）",
			"德秀（秀）",
		]) {
			if (SHEN_SHA_LUCK_ONLY.includes(name) || name in SHEN_SHA_DROPPED) continue;
			expect(getShenShaEntry(name).status).toMatch(/^(sourced|contested|unresolved)$/);
		}
	});

	test("Given 白虎（#442 裁定七归岁运） When 查原局目录 Then 报 SHEN_SHA_LUCK_ONLY，不当作未知名", () => {
		expect(SHEN_SHA_LUCK_ONLY).toEqual(["白虎"]);
		expect(SHEN_SHA_CATALOG.some((entry) => entry.name === "白虎")).toBe(false);
		expect(() => getShenShaEntry("白虎")).toThrow("SHEN_SHA_LUCK_ONLY");
	});

	test("Given 绝夫罡、绝妻罡、沐浴（#489 第六项拿掉） When 查目录 Then 报 SHEN_SHA_DROPPED 并写明理由，不当作未知名", () => {
		expect(Object.keys(SHEN_SHA_DROPPED)).toEqual(["绝夫罡", "绝妻罡", "沐浴"]);
		for (const name of Object.keys(SHEN_SHA_DROPPED)) {
			expect(SHEN_SHA_CATALOG.some((entry) => entry.name === name)).toBe(false);
			expect(SHEN_SHA_DROPPED[name]).toContain("author_guidance: AstroZi, 2026-12-03");
			expect(() => getShenShaEntry(name)).toThrow(`SHEN_SHA_DROPPED: 「${name}」`);
			expect(() => hasShenSha(name, "D", chart("甲子 甲子 甲子 甲子"))).toThrow("SHEN_SHA_DROPPED");
		}
	});

	test("名字不重复，查法 id 在条目内不重复", () => {
		const names = SHEN_SHA_CATALOG.map((entry) => entry.name);
		expect(new Set(names).size).toBe(names.length);
		for (const entry of SHEN_SHA_CATALOG) {
			const ids = entry.methods.map((method) => method.id);
			expect({ name: entry.name, unique: new Set(ids).size === ids.length }).toEqual({
				name: entry.name,
				unique: true,
			});
		}
	});

	test("目录里没有的名字直接报错", () => {
		expect(() => getShenShaEntry("不存在的煞")).toThrow("SHEN_SHA_UNKNOWN");
	});

	test("当前状态清单", () => {
		const by = (status: string) =>
			SHEN_SHA_CATALOG.filter((entry) => entry.status === status).map((entry) => entry.name);
		expect(by("sourced")).toEqual([
			"禄神",
			"羊刃",
			"阴刃",
			"天乙贵人",
			"金舆",
			"驿马",
			"将星",
			"华盖",
			"咸池",
			"桃花",
			"劫煞",
			"亡神",
			"灾煞",
			"孤辰",
			"寡宿",
			"元辰",
			"天罗",
			"地网",
			"月德贵人",
			"月德合",
			"天德贵人",
			"天德合",
			"德秀（德）",
			"德秀（秀）",
			"天赦",
			"十恶大败",
			"魁罡",
			"太极贵人",
			"文昌贵人",
			"学堂",
			"词馆",
			"三奇",
			"红艳",
			"红鸾",
			"天喜",
			"国印贵人",
			"暗金的煞",
		]);
		expect(by("contested")).toEqual([]);
		expect(by("unresolved")).toEqual([]);
	});
});

describe("出处", () => {
	test("sourced 至少一条默认查法且默认 id 都登记过，unresolved 没有查法，每条都有说明", () => {
		for (const entry of SHEN_SHA_CATALOG) {
			if (entry.status === "sourced")
				expect({ name: entry.name, ok: defaultMethodsOf(entry).length > 0 }).toEqual({
					name: entry.name,
					ok: true,
				});
			for (const id of entry.defaultMethodIds ?? [])
				expect({ name: entry.name, id, ok: entry.methods.some((m) => m.id === id) }).toEqual({
					name: entry.name,
					id,
					ok: true,
				});
			if (entry.status !== "sourced")
				expect({ name: entry.name, defaults: entry.defaultMethodIds }).toEqual({
					name: entry.name,
					defaults: undefined,
				});
			if (entry.status === "unresolved")
				expect({ name: entry.name, n: entry.methods.length }).toEqual({ name: entry.name, n: 0 });
			expect(entry.note.length).toBeGreaterThan(5);
		}
	});

	test("每条查法的出处是钉住的书章节、三命通会卷章、维基文库固定修订摘录或 author_guidance", () => {
		for (const entry of SHEN_SHA_CATALOG) {
			for (const method of entry.methods) {
				const ref = method.sourceRef;
				const fromBook = ref.document === SOURCE_DOCUMENT && ref.locator.startsWith("第");
				const fromSmth =
					ref.document === SMTH_DOCUMENT &&
					ref.locator.startsWith("卷") &&
					method.sourceFile.startsWith("docs/sources/sanming-tonghui/");
				const fromWiki =
					(Object.keys(WIKI_DOCUMENTS) as (keyof typeof WIKI_DOCUMENTS)[]).some(
						(key) =>
							WIKI_DOCUMENTS[key] === ref.document && WIKI_EXCERPT_OF[key] === method.sourceFile,
					) && WIKI_EXCERPTS.some((excerpt) => excerpt.file === method.sourceFile);
				const fromAuthor = ref.document.startsWith("author_guidance: ");
				expect({
					name: entry.name,
					method: method.id,
					ok: fromBook || fromSmth || fromWiki || fromAuthor,
				}).toEqual({ name: entry.name, method: method.id, ok: true });
				expect(ref.note.length).toBeGreaterThan(10);
			}
		}
	});
});

describe("禄神（第十三章一）", () => {
	test("Given 日干 When 查四柱 Then 命中的支与禄位表一致", () => {
		for (const stem of ALL_STEMS) {
			for (const branch of ALL_BRANCHES) {
				const withBranch = {
					...chart(`甲子 甲子 ${stem}子 甲子`),
					H: { stem: "甲" as StemName, branch },
				};
				expect(hasShenSha("禄神", "H", withBranch)).toBe(getLuPosition(stem) === branch);
			}
		}
	});

	test("岁禄、建禄、坐禄、归禄：甲日见寅在年月日时都算", () => {
		const hits = getShenShaHits(chart("丙寅 庚寅 甲寅 丙寅"), { skipGenderDependent: true }).filter(
			(hit) => hit.name === "禄神",
		);
		expect(hits.map((hit) => hit.pos)).toEqual(["Y", "M", "D", "H"]);
		expect(hits.every((hit) => hit.by === "D" && hit.method === "day-stem")).toBe(true);
	});
});

describe("羊刃（第十三章四）与阴刃（author_guidance 2026-09-18）", () => {
	test("阳干按羊刃表，阴干按阴刃表", () => {
		for (const stem of ALL_STEMS) {
			for (const branch of ALL_BRANCHES) {
				const c = { ...chart(`甲子 甲子 ${stem}子 甲子`), M: { stem: "甲" as StemName, branch } };
				expect(hasShenSha("羊刃", "M", c)).toBe(getYangRenPosition(stem) === branch);
				expect(hasShenSha("阴刃", "M", c)).toBe(getYinRenPosition(stem) === branch);
			}
		}
	});

	test("书例 戊午 戊午 丁未 甲辰：禄在年月，丁日不立羊刃，阴刃在巳不在盘上", () => {
		const names = getShenShaHits(chart("戊午 戊午 丁未 甲辰"), { skipGenderDependent: true }).map(
			(hit) => `${hit.name}@${hit.pos}`,
		);
		expect(names).toContain("禄神@Y");
		expect(names).toContain("禄神@M");
		expect(names.some((name) => name.startsWith("羊刃") || name.startsWith("阴刃"))).toBe(false);
	});

	test("书例 庚申 壬午 丙子 辛卯：丙日刃在午，落月支", () => {
		const hits = getShenShaHits(chart("庚申 壬午 丙子 辛卯"), { skipGenderDependent: true }).filter(
			(hit) => hit.name === "羊刃",
		);
		expect(hits.map((hit) => hit.pos)).toEqual(["M"]);
	});
});

describe("月德、月德合、德秀、天赦、十恶大败（三命通会，sourced）", () => {
	test("月德：寅午戌月丙、申子辰月壬、亥卯未月甲、巳酉丑月庚，看各柱天干", () => {
		const expected: Record<string, StemName> = {
			寅: "丙",
			午: "丙",
			戌: "丙",
			申: "壬",
			子: "壬",
			辰: "壬",
			亥: "甲",
			卯: "甲",
			未: "甲",
			巳: "庚",
			酉: "庚",
			丑: "庚",
		};
		for (const month of ALL_BRANCHES) {
			for (const stem of ALL_STEMS) {
				const c = {
					...chart(`甲子 甲${month} 甲子 甲子`),
					H: { stem, branch: "子" as BranchName },
				};
				expect(hasShenSha("月德贵人", "H", c)).toBe(expected[month] === stem);
			}
		}
	});

	test("月德合：午月见辛、子月见丁、卯月见己、酉月见乙", () => {
		expect(hasShenSha("月德合", "D", chart("甲子 甲午 辛丑 甲子"))).toBe(true);
		expect(hasShenSha("月德合", "D", chart("甲子 甲子 丁丑 甲子"))).toBe(true);
		expect(hasShenSha("月德合", "D", chart("甲子 甲卯 己丑 甲子"))).toBe(true);
		expect(hasShenSha("月德合", "D", chart("甲子 甲酉 乙丑 甲子"))).toBe(true);
		expect(hasShenSha("月德合", "D", chart("甲子 甲酉 辛丑 甲子"))).toBe(false);
	});

	test("德秀：寅月丙丁为德、戊癸为秀；申月己既是德也是秀", () => {
		const c = chart("丙子 甲寅 戊辰 丁卯");
		expect(
			getShenShaHits(c, { skipGenderDependent: true })
				.filter((hit) => hit.name === "德秀（德）")
				.map((hit) => hit.pos),
		).toEqual(["Y", "H"]);
		expect(
			getShenShaHits(c, { skipGenderDependent: true })
				.filter((hit) => hit.name === "德秀（秀）")
				.map((hit) => hit.pos),
		).toEqual(["D"]);
		const shen = chart("甲子 甲申 己丑 甲子");
		expect(hasShenSha("德秀（德）", "D", shen)).toBe(true);
		expect(hasShenSha("德秀（秀）", "D", shen)).toBe(true);
	});

	test("天赦：春戊寅、夏甲午、秋戊申、冬甲子，只看日柱", () => {
		expect(hasShenSha("天赦", "D", chart("甲子 丙寅 戊寅 甲子"))).toBe(true);
		expect(hasShenSha("天赦", "D", chart("甲子 丙午 甲午 甲子"))).toBe(true);
		expect(hasShenSha("天赦", "D", chart("甲子 丙戌 戊申 甲子"))).toBe(true);
		expect(hasShenSha("天赦", "D", chart("甲子 丙丑 甲子 甲子"))).toBe(true);
		expect(hasShenSha("天赦", "D", chart("甲子 丙午 戊寅 甲子"))).toBe(false);
		expect(hasShenSha("天赦", "Y", chart("戊寅 丙寅 戊寅 甲子"))).toBe(false);
	});

	test("十恶大败：十日之一在日柱才算，年柱同干支不算", () => {
		for (const day of [
			"甲辰",
			"乙巳",
			"壬申",
			"丙申",
			"丁亥",
			"庚辰",
			"戊戌",
			"癸亥",
			"辛巳",
			"己丑",
		]) {
			expect(hasShenSha("十恶大败", "D", chart(`甲子 甲子 ${day} 甲子`))).toBe(true);
		}
		expect(hasShenSha("十恶大败", "D", chart("甲子 甲子 甲子 甲子"))).toBe(false);
		expect(hasShenSha("十恶大败", "Y", chart("甲辰 甲子 甲辰 甲子"))).toBe(false);
	});

	test("十恶大败：原文字面的乙丑按 #489 裁定作己丑，乙丑日不算", () => {
		expect(hasShenSha("十恶大败", "D", chart("甲子 甲子 乙丑 甲子"))).toBe(false);
		expect(hasShenSha("十恶大败", "D", chart("甲子 甲子 己丑 甲子"))).toBe(true);
	});
});

describe("按查法查（contested 只能指名）", () => {
	test("天乙贵人（卷三）：按年干，甲戊庚丑未、乙己子申、丙丁酉亥、壬癸卯巳、辛寅午", () => {
		const expected: Record<StemName, readonly BranchName[]> = {
			甲: ["丑", "未"],
			戊: ["丑", "未"],
			庚: ["丑", "未"],
			乙: ["子", "申"],
			己: ["子", "申"],
			丙: ["酉", "亥"],
			丁: ["酉", "亥"],
			壬: ["卯", "巳"],
			癸: ["卯", "巳"],
			辛: ["寅", "午"],
		};
		for (const stem of ALL_STEMS) {
			for (const branch of ALL_BRANCHES) {
				const c = { ...chart(`${stem}子 甲子 甲子 甲子`), H: { stem: "甲" as StemName, branch } };
				expect(positions("天乙贵人", "year-stem", c).includes("H")).toBe(
					expected[stem].includes(branch),
				);
			}
		}
	});

	test("金舆（卷三）：甲子人禄在寅，辰为金舆", () => {
		expect(positions("金舆", "year-stem", chart("甲子 甲辰 甲子 甲子"))).toEqual(["M"]);
	});

	test("驿马：年支三合与书的地支分类两种口径", () => {
		const c = chart("甲寅 甲申 甲子 甲巳");
		expect(positions("驿马", "sanhe:Y", c)).toEqual(["M"]);
		expect(positions("驿马", "branch-class:四马", c)).toEqual(["Y", "M", "H"]);
	});

	test("将星、华盖、咸池、桃花、劫煞、亡神：年、日两种起查柱各按三合表（#442 裁定一）", () => {
		const tablesBy: Record<string, Record<string, BranchName>> = {
			将星: { 申: "子", 寅: "午", 巳: "酉", 亥: "卯" },
			华盖: { 申: "辰", 寅: "戌", 巳: "丑", 亥: "未" },
			咸池: { 申: "酉", 寅: "卯", 巳: "午", 亥: "子" },
			桃花: { 申: "酉", 寅: "卯", 巳: "午", 亥: "子" },
			劫煞: { 申: "巳", 寅: "亥", 巳: "寅", 亥: "申" },
			亡神: { 申: "亥", 寅: "巳", 巳: "申", 亥: "寅" },
		};
		for (const [name, table] of Object.entries(tablesBy)) {
			for (const [base, target] of Object.entries(table)) {
				expect(
					positions(name, "sanhe:Y", chart(`甲${base} 甲${base} 甲${base} 甲${target}`)),
				).toEqual(["H"]);
				expect(
					positions(name, "sanhe:D", chart(`甲${base} 甲${base} 甲${base} 甲${target}`)),
				).toEqual(["H"]);
			}
		}
	});

	test("灾煞（卷三）：只按年支起查，申子辰人在午、寅午戌人在子、巳酉丑人在卯、亥卯未人在酉；日柱查法不存在", () => {
		for (const [base, target] of Object.entries({ 申: "午", 寅: "子", 巳: "卯", 亥: "酉" })) {
			expect(
				positions("灾煞", "sanhe:Y", chart(`甲${base} 甲${base} 甲${base} 甲${target}`)),
			).toEqual(["H"]);
		}
		expect(() => getShenShaHitsByMethod("灾煞", "sanhe:D", chart("甲申 甲午 甲寅 甲子"))).toThrow(
			"SHEN_SHA_NO_METHOD",
		);
	});

	test("孤辰寡宿（卷三）：寅卯辰人巳为孤、丑为寡；亥子丑人寅为孤、戌为寡；余方依此推", () => {
		expect(positions("孤辰", "year-branch", chart("甲卯 甲巳 甲丑 甲子"))).toEqual(["M"]);
		expect(positions("寡宿", "year-branch", chart("甲卯 甲巳 甲丑 甲子"))).toEqual(["D"]);
		expect(positions("孤辰", "year-branch", chart("甲子 甲寅 甲戌 甲子"))).toEqual(["M"]);
		expect(positions("寡宿", "year-branch", chart("甲子 甲寅 甲戌 甲子"))).toEqual(["D"]);
		expect(positions("孤辰", "year-branch", chart("甲午 甲申 甲辰 甲子"))).toEqual(["M"]);
		expect(positions("寡宿", "year-branch", chart("甲酉 甲亥 甲未 甲子"))).toEqual(["D"]);
	});

	test("元辰（卷三）：甲子生男冲午前一位取未，甲子生女冲后一位取巳，乙丑生男（阴男）冲未后一位取午", () => {
		expect(positions("元辰", "year-branch", chart("甲子 甲未 甲巳 甲子", "male"))).toEqual(["M"]);
		expect(positions("元辰", "year-branch", chart("甲子 甲未 甲巳 甲子", "female"))).toEqual(["D"]);
		expect(positions("元辰", "year-branch", chart("乙丑 甲午 甲申 甲子", "male"))).toEqual(["M"]);
		expect(() =>
			getShenShaHitsByMethod("元辰", "year-branch", chart("甲子 甲未 甲巳 甲子")),
		).toThrow("SHEN_SHA_NEEDS_GENDER");
	});

	test("天罗地网（卷三）：戌人得亥、亥人得戌为天罗；辰人得巳、巳人得辰为地网", () => {
		expect(positions("天罗", "year-branch", chart("甲戌 甲亥 甲子 甲子"))).toEqual(["M"]);
		expect(positions("天罗", "year-branch", chart("甲亥 甲戌 甲子 甲子"))).toEqual(["M"]);
		expect(positions("地网", "year-branch", chart("甲辰 甲子 甲巳 甲子"))).toEqual(["D"]);
		expect(positions("地网", "year-branch", chart("甲子 甲辰 甲巳 甲子"))).toEqual([]);
	});

	test("天德（卷三、卷六拼表）：寅月丁、午月亥、辰月壬", () => {
		expect(positions("天德贵人", "month", chart("甲子 甲寅 丁丑 甲子"))).toEqual(["D"]);
		expect(positions("天德贵人", "month", chart("甲子 甲午 甲亥 甲子"))).toEqual(["D"]);
		expect(positions("天德贵人", "month", chart("甲子 壬辰 甲丑 甲子"))).toEqual(["M"]);
	});

	test("Given 天德四孟派（#442 裁定二） When 卯月、子月 Then 坤落申、巽落巳，不落未、辰；未戌丑月取甲丙庚", () => {
		expect(hasShenSha("天德贵人", "D", chart("甲子 甲卯 甲申 甲子"))).toBe(true);
		expect(hasShenSha("天德贵人", "D", chart("甲子 甲卯 甲未 甲子"))).toBe(false);
		expect(hasShenSha("天德贵人", "D", chart("甲子 甲子 甲巳 甲子"))).toBe(true);
		expect(hasShenSha("天德贵人", "D", chart("甲子 甲子 甲辰 甲子"))).toBe(false);
		expect(hasShenSha("天德贵人", "D", chart("甲子 乙未 甲丑 乙子"))).toBe(true);
		expect(hasShenSha("天德贵人", "D", chart("甲子 乙戌 丙丑 乙子"))).toBe(true);
		expect(hasShenSha("天德贵人", "D", chart("甲子 乙丑 庚丑 乙子"))).toBe(true);
	});

	test("魁罡（卷六，#442 裁定三）：庚辰、壬辰、戊戌、庚戌在日柱；戊辰不算", () => {
		for (const day of ["庚辰", "壬辰", "戊戌", "庚戌"])
			expect(hasShenSha("魁罡", "D", chart(`甲子 甲子 ${day} 甲子`))).toBe(true);
		expect(hasShenSha("魁罡", "D", chart("甲子 甲子 戊辰 甲子"))).toBe(false);
		expect(hasShenSha("魁罡", "Y", chart("庚辰 甲子 庚辰 甲子"))).toBe(false);
	});

	test("红鸾补出处后只有登记过的查法：指名未登记的查法报错", () => {
		const c = chart("甲子 丙午 丙寅 丁卯");
		expect(() => getShenShaHitsByMethod("红鸾", "year-stem", c)).toThrow("SHEN_SHA_NO_METHOD");
		expect(getShenShaEntry("红鸾").methods.map((method) => method.id)).toEqual(["year-branch"]);
	});
});

describe("#489 七项裁定（author_guidance: AstroZi, 2026-12-03）", () => {
	test("Given 天德合（协纪卷五） When 寅月、辰月、丑月 Then 落壬、丁、乙；卯午酉子四仲月无合", () => {
		expect(positions("天德合", "month", chart("甲子 甲寅 壬子 甲子"))).toEqual(["D"]);
		expect(positions("天德合", "month", chart("甲子 甲辰 甲子 丁卯"))).toEqual(["H"]);
		expect(positions("天德合", "month", chart("甲子 乙丑 甲子 甲子"))).toEqual(["M"]);
		for (const month of ["卯", "午", "酉", "子"]) {
			expect(positions("天德合", "month", chart(`甲子 甲${month} 壬子 丁卯`))).toEqual([]);
		}
	});

	test("Given 太极贵人 When 甲年、戊年、壬日 Then 甲落子午，戊落辰戌丑未不落申，壬落申巳", () => {
		expect(positions("太极贵人", "year-stem", chart("甲寅 甲子 甲午 甲卯"))).toEqual(["M", "D"]);
		expect(positions("太极贵人", "year-stem", chart("戊寅 甲辰 甲戌 甲丑"))).toEqual([
			"M",
			"D",
			"H",
		]);
		expect(positions("太极贵人", "year-stem", chart("戊寅 甲申 甲寅 甲寅"))).toEqual([]);
		expect(positions("太极贵人", "day-stem", chart("甲申 甲巳 壬寅 甲寅"))).toEqual(["Y", "M"]);
	});

	test("Given 文昌贵人（四库本「甲人蛇口」） When 辛年、甲年、乙日 Then 辛落未不落子，甲落巳，乙落亥", () => {
		expect(positions("文昌贵人", "year-stem", chart("辛寅 甲未 甲子 甲子"))).toEqual(["M"]);
		expect(positions("文昌贵人", "year-stem", chart("甲寅 甲巳 甲子 甲子"))).toEqual(["M"]);
		expect(positions("文昌贵人", "day-stem", chart("甲寅 甲子 乙寅 甲亥"))).toEqual(["H"]);
	});

	test("Given 红艳（照原文不改字） When 戊年、壬年 Then 戊落子、壬落巳", () => {
		expect(positions("红艳", "year-stem", chart("戊寅 甲子 甲寅 甲寅"))).toEqual(["M"]);
		expect(positions("红艳", "year-stem", chart("壬寅 甲巳 甲寅 甲子"))).toEqual(["M"]);
		expect(positions("红艳", "year-stem", chart("戊寅 甲辰 甲寅 甲寅"))).toEqual([]);
	});

	test("Given 学堂（纳音长生正位） When 甲子金命见辛巳、乙巳 Then 辛巳纳音金算，乙巳纳音火不算；年柱自身不算", () => {
		expect(positions("学堂", "nayin-changsheng", chart("甲子 辛巳 乙巳 甲子"))).toEqual(["M"]);
		expect(positions("学堂", "nayin-changsheng", chart("庚寅 甲子 甲子 己亥"))).toEqual(["H"]);
		expect(positions("学堂", "nayin-changsheng", chart("辛巳 甲子 甲子 甲子"))).toEqual([]);
	});

	test("Given 词馆（纳音临官正位） When 甲子金命见壬申、甲申 Then 壬申纳音金算，甲申纳音水不算", () => {
		expect(positions("词馆", "nayin-linguan", chart("甲子 壬申 甲申 甲子"))).toEqual(["M"]);
	});
});

describe("#442 裁定后进默认的条目", () => {
	test("Given 年申日亥 When 默认查驿马 Then 年起申子辰马在寅落月、日起亥卯未马在巳落时；四马分类口径不进默认", () => {
		const hits = getShenShaHits(chart("甲申 甲寅 甲亥 甲巳"), { skipGenderDependent: true }).filter(
			(hit) => hit.name === "驿马",
		);
		expect(hits.map((hit) => `${hit.pos}:${hit.method}`)).toEqual(["M:sanhe:Y", "H:sanhe:D"]);
		expect(hasShenSha("驿马", "Y", chart("甲申 甲寅 甲亥 甲巳"))).toBe(false);
		expect(positions("驿马", "branch-class:四马", chart("甲申 甲寅 甲亥 甲巳"))).toEqual([
			"Y",
			"M",
			"D",
			"H",
		]);
	});

	test("Given 桃花 When 默认查询 Then 只按年、日三合，子午卯酉分类要指名", () => {
		const c = chart("甲子 丙午 丙寅 丁卯");
		expect(hasShenSha("桃花", "H", c)).toBe(true);
		expect(hasShenSha("桃花", "Y", c)).toBe(false);
		expect(positions("桃花", "branch-class:四正", c)).toEqual(["Y", "M", "H"]);
	});

	test("Given 年申日寅 When 默认查灾煞 Then 只按年支（申子辰在午），日支寅午戌的子不算", () => {
		const hits = getShenShaHits(chart("甲申 甲午 甲寅 甲子"), { skipGenderDependent: true }).filter(
			(hit) => hit.name === "灾煞",
		);
		expect(hits.map((hit) => `${hit.pos}:${hit.by}`)).toEqual(["M:Y"]);
	});

	test("Given 盘上没有性别 When 默认查询 Then 不声明跳过就报错；声明跳过则不含元辰；有性别时含元辰", () => {
		const c = chart("甲子 甲未 甲巳 甲子");
		expect(() => getShenShaHits(c)).toThrow("SHEN_SHA_NEEDS_GENDER");
		expect(
			getShenShaHits(c, { skipGenderDependent: true }).some((hit) => hit.name === "元辰"),
		).toBe(false);
		expect(SHEN_SHA_NEEDS_GENDER).toEqual(["元辰"]);
		const male = getShenShaHits(chart("甲子 甲未 甲巳 甲子", "male")).filter(
			(hit) => hit.name === "元辰",
		);
		expect(male.map((hit) => hit.pos)).toEqual(["M"]);
	});

	test("Given 三奇（#442 裁定六） When 四柱天干见齐 Then 乙丙丁为天上、甲戊庚为地下，命中各干所在柱；辛壬癸不收", () => {
		const tian = getShenShaHitsByMethod("三奇", "tianshang", chart("乙卯 丙子 丁丑 甲子"));
		expect(tian.map((hit) => hit.pos)).toEqual(["Y", "M", "D"]);
		expect(getShenShaHitsByMethod("三奇", "dixia", chart("乙卯 丙子 丁丑 甲子"))).toEqual([]);
		expect(
			getShenShaHitsByMethod("三奇", "dixia", chart("甲子 戊子 庚子 辛子")).map((hit) => hit.pos),
		).toEqual(["Y", "M", "D"]);
		expect(
			getShenShaHitsByMethod("三奇", "tianshang", chart("甲子 乙丑 丙寅 丁卯")).map(
				(hit) => hit.pos,
			),
		).toEqual(["M", "D", "H"]);
		expect(
			getShenShaHits(chart("乙卯 丙子 甲丑 甲子"), { skipGenderDependent: true }).some(
				(hit) => hit.name === "三奇",
			),
		).toBe(false);
		expect(
			getShenShaHits(chart("辛卯 壬子 癸丑 甲子"), { skipGenderDependent: true }).some(
				(hit) => hit.name === "三奇",
			),
		).toBe(false);
		expect(
			SHEN_SHA_CATALOG.find((entry) => entry.name === "三奇")!.methods.map((m) => m.id),
		).toEqual(["tianshang", "dixia"]);
	});
});

describe("#442 补充裁定：天乙、金舆、天罗、地网年日都算", () => {
	test("Given 年甲日乙 When 默认查天乙 Then 年起丑未、日起子申各自命中，hit 带起查柱", () => {
		const hits = getShenShaHits(chart("甲子 甲丑 乙未 甲申"), { skipGenderDependent: true }).filter(
			(hit) => hit.name === "天乙贵人",
		);
		expect(hits.map((hit) => `${hit.pos}:${hit.method}`)).toEqual([
			"M:year-stem",
			"D:year-stem",
			"Y:day-stem",
			"H:day-stem",
		]);
	});

	test("Given 日干逐个 When 查天乙 day-stem Then 与年干表同表", () => {
		const expected: Record<StemName, readonly BranchName[]> = {
			甲: ["丑", "未"],
			戊: ["丑", "未"],
			庚: ["丑", "未"],
			乙: ["子", "申"],
			己: ["子", "申"],
			丙: ["酉", "亥"],
			丁: ["酉", "亥"],
			壬: ["卯", "巳"],
			癸: ["卯", "巳"],
			辛: ["寅", "午"],
		};
		for (const stem of ALL_STEMS) {
			for (const branch of ALL_BRANCHES) {
				const c = { ...chart(`甲子 甲子 ${stem}子 甲子`), H: { stem: "甲" as StemName, branch } };
				expect(positions("天乙贵人", "day-stem", c).includes("H")).toBe(
					expected[stem].includes(branch),
				);
			}
		}
	});

	test("金舆：年甲、日丙，禄前二辰各落辰、未", () => {
		expect(positions("金舆", "year-stem", chart("甲子 甲辰 丙子 甲未"))).toEqual(["M"]);
		expect(positions("金舆", "day-stem", chart("甲子 甲辰 丙子 甲未"))).toEqual(["H"]);
		expect(hasShenSha("金舆", "H", chart("甲子 甲辰 丙子 甲未"))).toBe(true);
	});

	test("天罗地网：戌日见亥、巳日见辰也算；同字不算", () => {
		expect(positions("天罗", "day-branch", chart("甲子 甲亥 甲戌 甲子"))).toEqual(["M"]);
		expect(positions("地网", "day-branch", chart("甲辰 甲子 甲巳 甲子"))).toEqual(["Y"]);
		expect(hasShenSha("天罗", "H", chart("甲子 甲子 甲戌 甲亥"))).toBe(true);
		expect(hasShenSha("天罗", "D", chart("甲子 甲子 甲戌 甲戌"))).toBe(false);
	});
});

describe("默认查询", () => {
	test("只含 sourced 神煞", () => {
		const sourced = new Set(
			SHEN_SHA_CATALOG.filter((entry) => entry.status === "sourced").map((entry) => entry.name),
		);
		for (const text of [
			"甲子 丙午 丙寅 丁卯",
			"戊午 戊午 丁未 甲辰",
			"庚申 壬午 丙子 辛卯",
			"丙寅 庚寅 甲寅 丙寅",
		]) {
			for (const hit of getShenShaHits(chart(text), { skipGenderDependent: true }))
				expect(sourced.has(hit.name)).toBe(true);
		}
	});

	test("甲子 丙午 丙寅 丁卯：羊刃在午，月德丙在月、日干", () => {
		const hits = getShenShaHits(chart("甲子 丙午 丙寅 丁卯"), { skipGenderDependent: true }).map(
			(hit) => `${hit.name}@${hit.pos}`,
		);
		expect(hits).toContain("羊刃@M");
		expect(hits).toContain("月德贵人@M");
		expect(hits).toContain("月德贵人@D");
	});

	test("Given 甲子年 When 默认查询 Then 红鸾在卯、天喜在酉（子年加卯、加酉）", () => {
		const hits = getShenShaHits(chart("甲子 丁卯 甲子 癸酉"), { skipGenderDependent: true }).map(
			(hit) => `${hit.name}@${hit.pos}`,
		);
		expect(hits).toContain("红鸾@M");
		expect(hits).toContain("天喜@H");
	});
});

/** 简体录入本《张果星宗》逐支、逐干表（摘录第 [11]、[12] 段），只作旁证对照，不作出处。 */
const ZHANGGUO_HONGLUAN = "卯寅丑子亥戌酉申未午巳辰";
const ZHANGGUO_TIANXI = "酉申未午巳辰卯寅丑子亥戌";
const ZHANGGUO_GUOYIN = "戌亥丑寅丑寅辰巳未申";

describe("2026-12-04 补出处：红鸾、天喜、国印贵人、暗金的煞（#489、#453）", () => {
	test("Given 十二年支 When 查红鸾、天喜 Then 子年起卯逆行、天喜在对冲，与《张果星宗》年支横取表逐支一致", () => {
		ALL_BRANCHES.forEach((year, index) => {
			const c = chart(`甲${year} 甲子 甲子 甲子`);
			const hongluan = ALL_BRANCHES.filter((branch) =>
				hasShenSha("红鸾", "H", { ...c, H: { stem: "甲", branch } }),
			);
			const tianxi = ALL_BRANCHES.filter((branch) =>
				hasShenSha("天喜", "H", { ...c, H: { stem: "甲", branch } }),
			);
			expect({ year, hongluan, tianxi }).toEqual({
				year,
				hongluan: [ZHANGGUO_HONGLUAN[index]],
				tianxi: [ZHANGGUO_TIANXI[index]],
			});
		});
	});

	test("Given 十天干 When 查国印贵人 Then 落禄前九位，与《张果星宗》以年干横取表逐干一致；年干、日干都起查", () => {
		ALL_STEMS.forEach((stem, index) => {
			const year = ALL_BRANCHES.filter((branch) =>
				getShenShaHitsByMethod("国印贵人", "year-stem", {
					...chart(`${stem}子 甲子 甲子 甲子`),
					H: { stem: "甲", branch },
				}).some((hit) => hit.pos === "H"),
			);
			const day = ALL_BRANCHES.filter((branch) =>
				getShenShaHitsByMethod("国印贵人", "day-stem", {
					...chart(`甲子 甲子 ${stem}子 甲子`),
					H: { stem: "甲", branch },
				}).some((hit) => hit.pos === "H"),
			);
			expect({ stem, year, day }).toEqual({
				stem,
				year: [ZHANGGUO_GUOYIN[index]],
				day: [ZHANGGUO_GUOYIN[index]],
			});
		});
		expect(getShenShaEntry("国印贵人").methods.map((method) => method.id)).toEqual([
			"year-stem",
			"day-stem",
		]);
	});

	test("Given 起查支属四正、四马、四库 When 查暗金的煞 Then 分别落巳、酉、丑；年支、日支都起查", () => {
		expect(positions("暗金的煞", "year-branch", chart("甲午 甲子 甲子 己巳"))).toEqual(["H"]);
		expect(positions("暗金的煞", "year-branch", chart("甲申 甲子 甲子 癸酉"))).toEqual(["H"]);
		expect(positions("暗金的煞", "year-branch", chart("甲戌 甲子 甲子 乙丑"))).toEqual(["H"]);
		expect(positions("暗金的煞", "day-branch", chart("甲子 甲子 甲寅 癸酉"))).toEqual(["H"]);
		expect(positions("暗金的煞", "day-branch", chart("甲子 甲子 甲辰 甲寅"))).toEqual([]);
		expect(getShenShaEntry("暗金的煞").methods.map((method) => method.id)).toEqual([
			"year-branch",
			"day-branch",
		]);
	});
});

test("从包顶层的 tables 命名空间可以取到", () => {
	expect(tables.getShenShaHits).toBe(getShenShaHits);
});

describe("命中落在天干、地支还是整柱（hit.on，卡片 .s/.b 位要用）", () => {
	const onOf = (name: string, methodId: string, c: ShenShaChart) =>
		getShenShaHitsByMethod(name, methodId, c).map((hit) => `${hit.pos}:${hit.on}`);
	test("天德：卯月落申（地支），寅月落丁（天干）", () => {
		const mao = getShenShaEntry("天德贵人").methods[0]!;
		expect(onOf("天德贵人", mao.id, chart("甲申 丁卯 庚午 丙子"))).toEqual(["Y:branch"]);
		expect(onOf("天德贵人", mao.id, chart("丁卯 壬寅 癸亥 甲子"))).toEqual(["Y:stem"]);
	});
	test("月德、三奇落天干；桃花落地支；魁罡整柱", () => {
		const yuede = getShenShaEntry("月德贵人").methods[0]!;
		expect(onOf("月德贵人", yuede.id, chart("甲子 丁卯 庚午 丙子"))).toEqual(["Y:stem"]);
		expect(onOf("三奇", "tianshang", chart("乙卯 丙子 丁丑 甲子"))).toEqual([
			"Y:stem",
			"M:stem",
			"D:stem",
		]);
		expect(onOf("桃花", "sanhe:Y", chart("甲申 甲酉 甲子 甲子"))).toEqual(["M:branch"]);
		expect(
			onOf("魁罡", getShenShaEntry("魁罡").methods[0]!.id, chart("甲子 丙寅 庚辰 丙子")),
		).toEqual(["D:pillar"]);
	});
});
