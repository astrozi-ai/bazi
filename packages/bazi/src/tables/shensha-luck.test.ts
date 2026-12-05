/**
 * 岁运神煞（#453）：原文明说岁运也论的条目按原文只论原文说的岁运柱；其余原局 sourced 神煞按作者
 * 2026-12-03 裁定一律套到大运、流年；官符按裁定取歌诀第五宫；丧门这一组与勾绞按《渊海子平》论大运也论大运
 * （校对裁定二）；白虎三说并列（校对裁定四）。
 * 期望值按《三命通会》原文手推（卷三论勾绞自带例「甲子阳命人，卯为勾，酉为绞；乙丑阴命人，辰为绞，戌为勾」）。
 * 摘句逐字核对在 `./shensha-source.test.ts`。
 */
import { BRANCHES, type BranchName, type StemName } from "@iching/core";
import { describe, expect, test } from "vitest";
import { SHEN_SHA_CATALOG, SHEN_SHA_PILLARS, type ShenShaChart, WIKI_EXCERPT } from "./shensha.ts";
import {
	getLuckShenShaEntry,
	getLuckShenShaHits,
	getLuckShenShaHitsByMethod,
	LUCK_NOT_APPLICABLE,
	LUCK_SHEN_SHA_CATALOG,
	type LuckColumn,
} from "./shensha-luck.ts";

function chart(text: string, gender?: "male" | "female"): ShenShaChart {
	const [Y, M, D, H] = text
		.split(" ")
		.map((pair) => ({ stem: pair[0] as StemName, branch: pair[1] as BranchName }));
	return { Y: Y!, M: M!, D: D!, H: H!, ...(gender === undefined ? {} : { gender }) };
}

/** 命中的神煞名，同名（年、日两条查法都中）只记一次。 */
function names(c: ShenShaChart, column: LuckColumn, ganZhi: string): string[] {
	return [
		...new Set(
			getLuckShenShaHits(c, {
				column,
				ganZhi: { stem: ganZhi[0] as StemName, branch: ganZhi[1] as BranchName },
			}).map((hit) => hit.name),
		),
	];
}

function branchOf(
	name: string,
	methodId: string,
	c: ShenShaChart,
	column: LuckColumn = "LN",
): BranchName[] {
	return (BRANCHES as readonly BranchName[]).filter(
		(branch) =>
			getLuckShenShaHitsByMethod(name, methodId, c, { column, ganZhi: { stem: "甲", branch } })
				.length > 0,
	);
}

const JIAZI_MALE = chart("甲子 丙寅 戊辰 庚申", "male");

describe("目录", () => {
	test("当前状态清单", () => {
		const by = (status: string) =>
			LUCK_SHEN_SHA_CATALOG.filter((entry) => entry.status === status).map((entry) => entry.name);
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
			"太极贵人",
			"文昌贵人",
			"红艳",
			"红鸾",
			"天喜",
			"国印贵人",
			"暗金的煞",
			"丧门",
			"吊客",
			"病符",
			"死符",
			"官符",
			"勾",
			"绞",
			"宅墓煞",
		]);
		expect(by("contested")).toEqual(["白虎"]);
		expect(by("unresolved")).toEqual([]);
	});

	test("Given 原局 sourced 神煞 When 看岁运目录 Then 要么有岁运条目，要么写明落不到岁运柱的理由", () => {
		const luckNames = LUCK_SHEN_SHA_CATALOG.map((entry) => entry.name);
		for (const entry of SHEN_SHA_CATALOG.filter((candidate) => candidate.status === "sourced")) {
			expect({
				name: entry.name,
				covered: luckNames.includes(entry.name) !== entry.name in LUCK_NOT_APPLICABLE,
			}).toEqual({ name: entry.name, covered: true });
		}
	});

	test("Given 原文没说岁运也论的条目 When 看出处 Then 是 #453 裁定一，大运、流年都论", () => {
		for (const name of ["将星", "桃花", "劫煞", "月德贵人"]) {
			for (const method of getLuckShenShaEntry(name).methods) {
				expect({ name, document: method.sourceRef.document, applies: method.applies }).toEqual({
					name,
					document: "author_guidance: AstroZi, 2026-12-03",
					applies: ["DY", "LN"],
				});
			}
		}
	});

	test("Given 套裁定一但原文也说岁运论的禄神、羊刃、华盖 When 看出处 Then 改引《三命通会》原文，查法仍大运、流年都论", () => {
		const expected = {
			禄神: "卷二·论大运",
			羊刃: "卷六·论阳刃（并见卷二·论太岁「谓之岁运并临，独羊刃、七煞为凶」）",
			华盖: "卷二·论大运",
		};
		for (const [name, locator] of Object.entries(expected)) {
			for (const method of getLuckShenShaEntry(name).methods) {
				expect({
					name,
					document: method.sourceRef.document.startsWith("《三命通会》"),
					locator: method.sourceRef.locator,
					applies: method.applies,
				}).toEqual({ name, document: true, locator, applies: ["DY", "LN"] });
			}
		}
	});

	test("Given 每条查法 When 看出处 Then 岁运出处和查表出处都在，且至少适用一根岁运柱", () => {
		for (const entry of LUCK_SHEN_SHA_CATALOG) {
			for (const method of entry.methods) {
				expect(method.applies.length).toBeGreaterThan(0);
				expect(method.sourceRef.locator.length).toBeGreaterThan(0);
				expect(method.tableRef.locator.length).toBeGreaterThan(0);
			}
		}
	});

	test("Given 与原局同名的条目 When 看查表出处 Then 就是原局那条查法的 sourceRef，不另抄表", () => {
		for (const entry of LUCK_SHEN_SHA_CATALOG) {
			const natal = SHEN_SHA_CATALOG.find((candidate) => candidate.name === entry.name);
			if (natal === undefined) continue;
			for (const method of entry.methods) {
				expect(method.tableRef).toBe(
					natal.methods.find((candidate) => candidate.id === method.id)!.sourceRef,
				);
			}
		}
	});

	test("Given 原局按起查柱推目标干支的查法 When 比 targets 与 hitAt Then 每柱结论一致", () => {
		const sample = [
			JIAZI_MALE,
			chart("乙丑 戊寅 壬戌 辛亥", "female"),
			chart("庚戌 乙酉 丙辰 癸巳", "male"),
		];
		for (const entry of SHEN_SHA_CATALOG) {
			for (const method of entry.methods) {
				if (method.targets === undefined) continue;
				for (const c of sample) {
					for (const pos of SHEN_SHA_PILLARS) {
						expect({ name: entry.name, id: method.id, pos, hit: method.hitAt(c, pos) }).toEqual({
							name: entry.name,
							id: method.id,
							pos,
							hit:
								method.targets(c).includes(c[pos].stem) ||
								method.targets(c).includes(c[pos].branch),
						});
					}
				}
			}
		}
	});

	test("目录里没有的名字、白虎没有的查法 id 报错", () => {
		expect(() => getLuckShenShaEntry("不存在的煞")).toThrow("SHEN_SHA_LUCK_UNKNOWN");
		expect(() =>
			getLuckShenShaHitsByMethod("白虎", "year-branch", JIAZI_MALE, {
				column: "LN",
				ganZhi: { stem: "甲", branch: "寅" },
			}),
		).toThrow("SHEN_SHA_NO_METHOD");
	});

	test("Given 丧门这一组与勾绞 When 看大运查法 Then 与流年同表，出处是校对裁定二（《渊海子平》论大运）", () => {
		for (const name of ["丧门", "吊客", "病符", "死符", "官符", "勾", "绞"]) {
			const methods = getLuckShenShaEntry(name).methods;
			expect({
				name,
				ids: methods.map((m) => `${m.id}@${m.applies.join("")}`),
				dayunRef: methods[1]?.sourceRef.locator,
				sameTable: methods[0]?.tableRef === methods[1]?.tableRef,
			}).toEqual({
				name,
				ids: ["year-branch@LN", "year-branch:dayun@DY"],
				dayunRef: "#453 校对裁定二：《渊海子平》论大运",
				sameTable: true,
			});
		}
	});

	test("Given 校对裁定二、四引的书外原文 When 看岁运出处 Then 摘句钉在维基文库摘录，查表出处不变", () => {
		const cited: readonly (readonly [string, string])[] = [
			...["丧门", "吊客", "病符", "死符", "官符", "勾", "绞"].map(
				(name) => [name, "year-branch:dayun"] as const,
			),
			["白虎", "suihou4"],
			["白虎", "zaisha:sanhe:Y"],
			["白虎", "taishen:Y"],
		];
		for (const [name, id] of cited) {
			const method = getLuckShenShaEntry(name).methods.find((candidate) => candidate.id === id);
			expect({
				name,
				id,
				sourceFile: method?.sourceFile,
				ownTable: method?.tableRef === method?.sourceRef,
			}).toEqual({ name, id, sourceFile: WIKI_EXCERPT, ownTable: id === "suihou4" });
		}
	});
});

describe("Given 甲子年阳男（日柱戊辰）", () => {
	test("When 流年见寅 Then 驿马（申子辰马在寅）、孤辰（亥子丑见寅）、丧门（命前二辰）", () => {
		expect(names(JIAZI_MALE, "LN", "甲寅")).toEqual(["驿马", "孤辰", "丧门"]);
	});

	test("When 大运见寅 Then 驿马、丧门：孤辰原文只论流年，丧门按《渊海子平》大运也论", () => {
		expect(names(JIAZI_MALE, "DY", "甲寅")).toEqual(["驿马", "丧门"]);
	});

	test("When 大运、流年见未 Then 天乙贵人（甲、戊贵在丑未）、金舆（戊禄巳前二辰）、元辰（阳男冲前一位）、太极（戊日辰戌丑未）、宅墓煞（墓在年支后五位）都论", () => {
		expect(names(JIAZI_MALE, "DY", "乙未")).toEqual([
			"天乙贵人",
			"金舆",
			"元辰",
			"太极贵人",
			"宅墓煞",
		]);
		expect(names(JIAZI_MALE, "LN", "乙未")).toEqual([
			"天乙贵人",
			"金舆",
			"元辰",
			"太极贵人",
			"宅墓煞",
		]);
	});

	test("When 见巳 Then 禄神（戊禄巳）、劫煞（申子辰劫在巳）、文昌（甲人蛇口）、暗金的煞（子年四正在巳）、死符与宅墓煞（年支前五位）两列都论；大运另有地网（只论行运）", () => {
		expect(names(JIAZI_MALE, "DY", "己巳")).toEqual([
			"禄神",
			"劫煞",
			"地网",
			"文昌贵人",
			"暗金的煞",
			"死符",
			"宅墓煞",
		]);
		expect(names(JIAZI_MALE, "LN", "己巳")).toEqual([
			"禄神",
			"劫煞",
			"文昌贵人",
			"暗金的煞",
			"死符",
			"宅墓煞",
		]);
	});

	test("When 见丙午 Then 地支午带羊刃、灾煞、太极（甲年子午）、红艳（甲逢午），天干丙带月德、德（寅月）", () => {
		const hits = getLuckShenShaHits(JIAZI_MALE, {
			column: "DY",
			ganZhi: { stem: "丙", branch: "午" },
		});
		expect(hits.map((hit) => `${hit.name}:${hit.on}`)).toEqual([
			"羊刃:branch",
			"灾煞:branch",
			"月德贵人:stem",
			"德秀（德）:stem",
			"太极贵人:branch",
			"红艳:branch",
		]);
	});

	test("When 逐支看流年 Then 吊客戌、病符亥、勾卯、绞酉（与卷三论勾绞的甲子例一致）", () => {
		expect(branchOf("吊客", "year-branch", JIAZI_MALE)).toEqual(["戌"]);
		expect(branchOf("病符", "year-branch", JIAZI_MALE)).toEqual(["亥"]);
		expect(branchOf("勾", "year-branch", JIAZI_MALE)).toEqual(["卯"]);
		expect(branchOf("绞", "year-branch", JIAZI_MALE)).toEqual(["酉"]);
		expect(branchOf("寡宿", "year-branch", JIAZI_MALE)).toEqual(["戌"]);
	});

	test("When 大运见戌 Then 报吊客（大运也论），不报寡宿（只论流年）；太极（戊日辰戌丑未）、国印（甲禄寅前九位戌）两列都论", () => {
		expect(names(JIAZI_MALE, "DY", "甲戌")).toEqual(["太极贵人", "国印贵人", "吊客"]);
		expect(names(JIAZI_MALE, "LN", "甲戌")).toEqual(["寡宿", "太极贵人", "国印贵人", "吊客"]);
	});

	test("When 逐支看流年官符 Then 按歌诀第五宫落辰（年支前四位），不是正文前五辰的巳", () => {
		expect(branchOf("官符", "year-branch", JIAZI_MALE)).toEqual(["辰"]);
		expect(names(JIAZI_MALE, "LN", "甲辰")).toContain("官符");
		expect(names(JIAZI_MALE, "DY", "甲辰")).toContain("官符");
	});
});

describe("Given 宅墓煞（四库本卷三，大运、流年都论）", () => {
	test("When 甲子年逐支看 Then 宅在巳（年支前五位）、墓在未（后五位），大运、流年同", () => {
		for (const column of ["DY", "LN"] as const) {
			expect(branchOf("宅墓煞", "zhai:year-branch", JIAZI_MALE, column)).toEqual(["巳"]);
			expect(branchOf("宅墓煞", "mu:year-branch", JIAZI_MALE, column)).toEqual(["未"]);
		}
	});

	test("When 看出处 Then 岁运出处是《渊海子平》论太岁、论大运，查表出处是四库本卷三（不是作者本的「灾」）", () => {
		const entry = getLuckShenShaEntry("宅墓煞");
		expect(entry.status).toBe("sourced");
		for (const method of entry.methods) {
			expect(method.sourceFile).toBe(WIKI_EXCERPT);
			expect(method.tableRef.document).toContain("oldid=657369");
			expect(method.tableRef.note).toContain("讹字");
		}
	});
});

describe("Given 白虎四说并列（校对裁定四；纳音旺位对宫 2026-12-04 补钉）", () => {
	test("When 甲子年（海中金）指名纳音旺位对宫 Then 金旺酉、对宫卯", () => {
		expect(branchOf("白虎", "nayin-wang-chong:Y", JIAZI_MALE)).toEqual(["卯"]);
	});

	test("When 逐纳音五行看 Then 水土午、金卯、木酉、火子（「水土须来午上寻，金人切忌卯来侵，木居酉位火居子」）", () => {
		const cases: readonly [string, BranchName][] = [
			["丙子 甲子 甲子 甲子", "午"],
			["庚午 甲子 甲子 甲子", "午"],
			["甲子 甲子 甲子 甲子", "卯"],
			["壬午 甲子 甲子 甲子", "酉"],
			["丙寅 甲子 甲子 甲子", "子"],
		];
		for (const [text, expected] of cases) {
			expect({ text, hits: branchOf("白虎", "nayin-wang-chong:Y", chart(text, "male")) }).toEqual({
				text,
				hits: [expected],
			});
		}
	});

	test("When 看状态 Then 仍是 contested，四种查法都要指名", () => {
		const entry = getLuckShenShaEntry("白虎");
		expect(entry.status).toBe("contested");
		expect(entry.methods.map((method) => method.id)).toEqual([
			"suihou4",
			"zaisha:sanhe:Y",
			"taishen:Y",
			"nayin-wang-chong:Y",
		]);
	});
});

describe("Given 白虎三说并列（校对裁定四）", () => {
	test("When 默认查询 Then 不出白虎，要指名查法", () => {
		for (const branch of BRANCHES as readonly BranchName[]) {
			expect(names(JIAZI_MALE, "LN", `甲${branch}`)).not.toContain("白虎");
		}
	});

	test("When 甲子年逐支指名查 Then 岁后四辰申、同灾煞午（申子辰）、五行胎神卯（海中金，金生巳胎卯）", () => {
		expect(branchOf("白虎", "suihou4", JIAZI_MALE)).toEqual(["申"]);
		expect(branchOf("白虎", "zaisha:sanhe:Y", JIAZI_MALE)).toEqual(["午"]);
		expect(branchOf("白虎", "taishen:Y", JIAZI_MALE)).toEqual(["卯"]);
		expect(branchOf("白虎", "taishen:Y", JIAZI_MALE, "DY")).toEqual(["卯"]);
	});

	test("When 庚申、庚寅年（纳音木）Then 胎神在酉，合小注例「庚申庚寅之木见癸酉」", () => {
		expect(branchOf("白虎", "taishen:Y", chart("庚申 戊寅 甲子 甲子", "male"))).toEqual(["酉"]);
		expect(branchOf("白虎", "taishen:Y", chart("庚寅 戊寅 甲子 甲子", "male"))).toEqual(["酉"]);
	});
});

describe("Given 阴阳男女", () => {
	test("When 乙丑年阴男 Then 辰为绞、戌为勾（卷三论勾绞例）", () => {
		const c = chart("乙丑 戊寅 壬戌 辛亥", "male");
		expect(branchOf("绞", "year-branch", c)).toEqual(["辰"]);
		expect(branchOf("勾", "year-branch", c)).toEqual(["戌"]);
	});

	test("When 甲子年阳女 Then 元辰在冲后一位巳，勾酉绞卯", () => {
		const c = chart("甲子 丙寅 戊辰 庚申", "female");
		expect(branchOf("元辰", "year-branch", c, "DY")).toEqual(["巳"]);
		expect(branchOf("勾", "year-branch", c)).toEqual(["酉"]);
		expect(branchOf("绞", "year-branch", c)).toEqual(["卯"]);
	});

	test("When 盘上没有性别 Then 默认查询报 SHEN_SHA_NEEDS_GENDER；声明跳过时不出元辰、勾、绞", () => {
		const c = chart("甲子 丙寅 戊辰 庚申");
		expect(() => names(c, "LN", "乙未")).toThrow("SHEN_SHA_NEEDS_GENDER");
		const hits = getLuckShenShaHits(
			c,
			{ column: "LN", ganZhi: { stem: "乙", branch: "未" } },
			{ skipGenderDependent: true },
		);
		expect(hits.map((hit) => `${hit.name}:${hit.method}`)).toEqual([
			"天乙贵人:year-stem",
			"天乙贵人:day-stem",
			"金舆:day-stem",
			"太极贵人:day-stem",
			"宅墓煞:mu:year-branch",
		]);
	});
});
