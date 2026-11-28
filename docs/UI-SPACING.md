# UI Spacing

## Problem

At 804×1024 and 1600×1000 the card action row sat on the card border. Adjacent cards had no visible gap, and a card in a busy column was cut off before its summary and actions.

`.tb-columnBody` is a flex column with a `max-height` and `overflow-y:auto`. Each `.tb-card` was also a flex item with `overflow:hidden`. The card's overflow made its automatic minimum size zero, so the cards shrank below their content instead of letting the column scroll.

Measured in DSH before the fix:

- Card `offsetHeight` 253, `scrollHeight` 493.
- Action row 230px below the card top, outside the card border.
- Column body `scrollHeight` 1660 with no scrollable overflow left after the cards were compressed.

## Fix

- Spacing tokens on `.tb-page`: `--tb-space-1` 4px, `--tb-space-2` 8px, `--tb-space-3` 12px, `--tb-space-4` 16px.
- `.tb-columnBody` gap and padding 12px. Cards have `flex:0 0 auto`, so they keep their content height and the column scrolls.
- `.tb-card` padding 12px on every side and gap 8px. `overflow:hidden` is removed; the content sets the height.
- `.tb-cardActions` stays in normal flow with a 4px top padding. There is no absolute positioning or negative margin.
- The same tokens cover the header tools, search, counts, empty state, loading notice, summary block, detail grid, lists, and toast.
- Titles, reasons, and summary headlines wrap long unbroken text instead of overflowing.
- The summary regenerate button keeps its compact width inside the summary column.

At the attention column scroll end, the last card's bottom edge stays 12px above the body's bottom and its action row is visible.

## Evidence

| View | Before | After |
| --- | --- | --- |
| 804×1024, horizontal columns | `screenshots/spacing/before-804.png` | `screenshots/spacing/after-804.png` |
| 1600×1000, five columns | `screenshots/spacing/before-1600.png` | `screenshots/spacing/after-1600.png` |
| 750×1200, single column | `screenshots/spacing/before-single.png` | `screenshots/spacing/after-single.png` |
| 1600×1000, summary expanded | `screenshots/spacing/before-expanded.png` | `screenshots/spacing/after-expanded.png` |

The scroll-end proof is `screenshots/spacing/after-scroll-bottom.png`.

## Verification

`npm run check` and `npm run test:client` pass. The client test pins the tokens, the card's `flex:0 0 auto`, the absence of card `overflow:hidden`, and the action row's normal-flow spacing.
