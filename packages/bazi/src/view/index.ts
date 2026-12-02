/**
 * `@iching/bazi/view` —— 八字排盘 view-model（7 × 13 排盘表 + 每个可选年份的大运 / 流年 / 流月行 + 干支作用条目）。
 *
 * 纯函数、纯 JSON：`buildBaziPaipanView` 从一张 `BasicChartResult` 一次算完，渲染端用 `selectBaziPaipanYear`
 * 查表，不再调引擎。解说文字、默认选中年、分页与显示清洗都是应用的事，不在这里。
 */
export { buildBaziPaipanView } from "./build-view.ts";
export { BAZI_PAIPAN_EMPTY_COLUMN } from "./pillar-column.ts";
export { selectBaziPaipanYear } from "./select.ts";
export { PAIPAN_VIEW_RULE_REFS } from "./source-refs.ts";
export type { PaipanViewRuleRef } from "./source-refs.ts";
export { BaziPaipanViewError } from "./validate.ts";
export { BAZI_PAIPAN_VIEW_VERSION, PAIPAN_PLACEHOLDER } from "./types.ts";
export type * from "./types.ts";
