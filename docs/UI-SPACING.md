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

## Project picker in the app bar

The project picker sat beside a 32px square icon button and the connection status but used its own
rhythm: a 4px internal gap, 8px inline padding, and a chevron that relied on the text baseline. Its
popover was anchored with `right:0` alone, so a narrow header could push it past the viewport edge,
and `.tb-pickerList` scrolled without `min-height:0`, which let a long repository list push the
search header and footer out of the panel.

The fix keeps the same component, callbacks, ARIA roles, and keyboard behaviour:

- `.tb-pickerButton` is 32px high with an 8px internal gap and 12px inline padding, the same
  border, radius, and hover as `.tb-iconButton` and the module segmented control. The label owns the
  remaining width and ellipsizes; the chevron is its own centered flex item, tinted with
  `--dsw-alias-label-tertiary`.
- `.tb-pickerPop` right-aligns to its trigger with an 8px offset and caps its width at
  `calc(100vw - 2 * var(--tb-space-4))`. On open, and on resize or scroll while open, the picker
  measures the trigger and shifts the panel with `clampPickerPopoverLeft` so it can never leave the
  16px viewport gutter on either side. The shift preserves the right-aligned attachment instead of
  re-centering the panel. `.tb-appbar` now owns a stacking context (`z-index:32`) so the panel and
  its scrim stay above the board.
- The measured regression: at a 500px viewport the wrapped trigger's right edge is 331px, so an
  unshifted 380px panel would start at -49px. `clampPickerPopoverLeft(331, 380, 500)` returns 16,
  and the picker applies the resulting 65px `right` shift. Comparing the same trigger at 390, 440,
  600, 760, and 800 keeps every left edge at or right of the gutter.
- `.tb-pickerList` gets `min-height:0`; it is the only scroll container, while the search header and
  footer stay pinned inside the max-height column.
- `.tb-popover` is a border box with `overflow:hidden` and the footer is an in-flow flex child, so
  `popoverBottom - footerBottom` is exactly the 1px bottom border. The footer is inside the border,
  not sitting on or past it.
- "All projects" is an inset section: 8px side margins, the panel's 12px text inset, and an inset
  1px divider instead of a square, full-bleed edge.
- Rows use 8px vertical and 12px horizontal padding. Selection adds an inset `--dsw-alias-border-l2`
  ring on top of `--dsw-alias-bg-layer-2` so it reads in both light and dark themes. Names and paths
  keep their `title` tooltips; the status group may shrink and the error label caps at 140px.
- At `<=760px` the picker grows (`flex:1 1 260px`) to share the header row with the settings button,
  the trigger fills that width, and the popover stays capped to the viewport.

`npm run test:client` pins the trigger height, gap and padding, the popover anchoring/width rule,
the horizontal clamp across the measured 390-800px widths, `min-height:0` on the list, the row and
selected-state rules, the inset "All projects" divider, the footer's in-flow placement, and the
mobile rules.

`docs/screenshots/watch-project-picker.png` was not regenerated: this environment has no DSH render
target. The 500px overflow was measured in a real DSH web profile and is pinned by the geometry
test; the screenshot itself would need a separate DSH render.
