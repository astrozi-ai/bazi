/**
 * 排盘 view 自己定下的口径与它读的表的出处清单。表本身的出处在各表的 `sourceRef` 导出里，这里只登记 view 层
 * 新引入的取舍；`unresolved` 的项没有书源，沿用来源表的做法，不是裁定。
 */
import { SOURCE_DOCUMENT } from "@iching/core";

export interface PaipanViewRuleRef {
	readonly id: string;
	readonly status: "sourced" | "contested" | "unresolved";
	/** 书名章节、研究稿路径与小节、或上游血缘。 */
	readonly sourceRef: string;
	readonly note: string;
}

export const PAIPAN_VIEW_RULE_REFS: readonly PaipanViewRuleRef[] = [
	{
		id: "half-vs-arch",
		status: "sourced",
		sourceRef: `${SOURCE_DOCUMENT} 第六章五；docs/researches/20260914-zuogong-school-node-catalog.md §2 L1.branch.trine`,
		note: "两支同属一三合局：含中神（relations 三合表成员序第二位）为半合，缺中神为拱；与 blind8s relations.branch.trine 同一分法。",
	},
	{
		id: "absolute-four-pairs",
		status: "sourced",
		sourceRef: `${SOURCE_DOCUMENT} 第十章二（导出件第 1038–1046 行，地支相绝，双向互绝四组）；author_guidance: AstroZi, 2026-12-03「排盘可以放」「同意。用四组双向互绝」`,
		note: "干支作用列绝，问 relations 的 isBranchAbsolute（寅酉、卯申、午亥、子巳）；有向十二条无书源不取。",
	},
	{
		id: "natal-shensha",
		status: "sourced",
		sourceRef: "open/bazi/src/tables/shensha.ts getShenShaHits（每条查法自带 sourceRef）",
		note: "原局四柱只取默认查询命中的神煞名。",
	},
	{
		id: "luck-shensha",
		status: "sourced",
		sourceRef:
			"open/bazi/src/tables/shensha-luck.ts getLuckShenShaHits（每条查法自带岁运出处和查表出处）",
		note: "大运、流年两列只取岁运默认查询命中的神煞名；原文没说岁运也论的原局神煞按作者 2026-12-03 裁定一律套岁运（#453）。",
	},
	{
		id: "month-strength",
		status: "sourced",
		sourceRef: `${SOURCE_DOCUMENT} 第二章五（tables.MONTH_STRENGTH_SOURCE）`,
		note: "旺衰列：本列天干五行对原局月令的旺相休囚死。",
	},
	{
		id: "dayun-calendar-years",
		status: "unresolved",
		sourceRef:
			"lineage: AstroZi packages/shared/src/domain/bazi/iching-paipan/fortune.ts（dayunSeeds）",
		note: "第 i 步大运占 startDate.year + 10i 起的十个公历年；换运实际在 startDate 的月份，表按年取整。",
	},
	{
		id: "dayun-nominal-age",
		status: "sourced",
		sourceRef: "author_guidance: AstroZi, 2026-12-24「统一为虚岁」",
		note: "大运行的岁数按虚岁（所占公历年 − 出生年 + 1），与流年、小运同一算法；起运「X岁X个月」是出生到起运的时长，不改。",
	},
	{
		id: "liunian-calendar-year",
		status: "unresolved",
		sourceRef: "lineage: astrozi-ai/bazi packages/bazi/src/paipan/calendar.ts（yearGanZhi）",
		note: "流年格按公历年标该年立春起的干支年，不在立春前后拆格。",
	},
];
