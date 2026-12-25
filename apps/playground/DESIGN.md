# Playground design standards

The playground is the reference UI for `@iching/bazi`, built with [NSH](https://github.com/longbridge/nsh) TSX.
Its chart is AstroZi's mobile 排盘 sheet: the classic 7 × 13 grid, laid out cell for cell.

## Data flow

input → tyme4ts → chart engine → hooks → cached view → UI

- **Input** (`pages/InputPage.tsx`): wheels on a phone, a typed line and number fields on a desktop
  (`platform.desktop` picks); 公历 or 农历, whose month list is the year's own, 闰月 included; 男 / 女.
- **tyme4ts**: `toChartInput` converts the entry to the engine's Gregorian moment once; a date or leap month that
  does not exist is refused before anything is computed.
- **Chart engine**: `@iching/bazi`, bundled into `packages/bazi/nsh/` by `bun run engine:nsh` (an NSH app does not
  import npm packages). The bundle is a build product; the package source is the only authority.
- **Hooks** (`engine/hooks.ts`): `useSheet` loads the chart as a resource; `useSelection` holds the selected year.
  The fortune table keeps its own paging and expansion.
- **Cache** (`engine/sheet.ts`): one computation per moment, keyed by the engine's own moment, so a lunar and a
  Gregorian entry of the same day share it; switching 大运, 流年 or pages only looks up the view.
- **UI** renders the view and `selectBaziPaipanYear` and computes nothing.

## Where the UI lives

The components live in [astrozi-ai/mingli-ui](https://github.com/astrozi-ai/mingli-ui), the one source of every 命理 UI
(fortune-algo ADR-0005 §7), so other apps (and AstroZi's own) build on the same ones. The playground depends on it by
name in `nsh.json` and keeps only its pages, hooks, cache and samples.

| Entry | Holds |
| --- | --- |
| `mingli-ui` | `Header`, the 五行 theme |
| `mingli-ui/input` | the two birth forms, their form model, and Wheel, NumberColumn, ChoicePair, SwitchRow |
| `mingli-ui/bazi` | `BaziPaipan`: the 排盘 sheet over the 大运 / 流年 / 流月 table |

`mingli-ui` imports the view and calendar types by package name; `tsconfig.json` points them at this repository's
engine build and its `@iching/core`.

## The sheet

| Rows | Columns |
| --- | --- |
| 日期 (headings), 主星, 天干, 地支, 藏干, 星运, 旺衰, 纳音, 神煞, 起运 | 日期 / 流年 / 大运 / 年柱 / 月柱 / 日柱 / 时柱 |
| 大运, 流年, 流月 | ten cells each, a pager in the last |

Sizes, colors and paging of the sheet are mingli-ui's (`mingli-ui/bazi`); the playground passes the view and the selected year.

## Tokens (`theme.json`)

`theme.json` is the app's host theme: surfaces, borders, text and the action color in light and dark, which
mingli-ui's components read (`bg-card`, `border-border`, `text-foreground`, `primary`), plus the playground's own
`radius-card` and `text-info`. The 五行 colors of the sheet come from mingli-ui's `MingliTheme`.

| Role | Tokens |
| --- | --- |
| Surfaces | `background`, `card`, `muted`, `secondary`, `popover`, `accent` |
| Action | `primary` (brand purple in light, gold in dark), `ring` |
| Lines | `border`, `input` |
| Type | `text-info` |

No literal colors outside `theme.json`. Colors carry 五行 identity, never a judgement.

## Language

Simplified Chinese. Domain terms (八字, 大运, 十神, 纳音, 神煞) stay in Chinese in every locale. The sheet shows
chart facts; 神煞 is labelled as AstroZi's current method, not yet checked rule by rule against the source.
