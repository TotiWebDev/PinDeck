# PinDeck design system — master

Source of truth for every screen. Tokens live in [`tokens.css`](tokens.css) (primitive → semantic → component). Page-specific overrides go in `design-system/pages/<page>.md` when needed.

## Idea

PinDeck is a work tool that is *full of pictures*: pins are loud, colourful 2:3 images. So the app chrome stays quiet and light, and **the pins themselves are the colour on every screen**. The one brand hue (raspberry `#b8336a`) appears only on small marks: the scheduled status, today's line on the calendar, the active nav icon, the main chart series. Its pale tints carry areas (active nav row, scheduled badges).

Signature element: **the pin thumbnail as the unit of everything.** Today's queue, calendar cells, board rows and history rows all show the real 2:3 pin thumbnail, never a generic icon or a title alone.

## Style

- Light, flat, "accent ladder". No gradients, glows, glass, shadows on things at rest (shadow only on menus, dialogs, a pin being dragged).
- Surfaces separated by a 1px `--border` or one tone step.
- Colour budget 3–10% of the chrome, almost all pale tints.
- Primary button is near-black; the hue is kept for data and status.
- No violet/indigo, no emoji, no icon-in-tinted-square cards, no sparklines on KPIs.

## Type

DM Sans (400/500/600/700), one family. Sizes: 32 title · 18 section · 24 KPI · 14 body · 12 small. Sentence case, no tracked capitals. `tabular-nums` on times, counts and tables.

## Shell

Ruled T-frame: 230px sidebar + 64px top bar on one ground, divided by 1px rules.
- Sidebar: product mark + "PinDeck", nav on a 40px pitch: Today, Content, Studio, Calendar, Boards, History, Settings.
- Top bar: global search (pins, URLs, boards) on the left; Pinterest account switcher (avatar + handle) at the right end behind a full-height divider.
- Phone: bottom bar with Today, Calendar, Studio, History, More.

## Pin status — each has its own mark

| Status | Mark | Tokens |
|---|---|---|
| Draft | grey fill | `--status-draft-*` |
| Scheduled | raspberry tint fill | `--status-scheduled-*` |
| Publishing | scheduled fill + spinner | — |
| Published | green fill + check | `--status-published-*` |
| Failed | red fill + "Retry" | `--status-failed-*` |
| Paused board | amber, dashed outline | `--status-paused-*` |

Status is always text + mark, never colour alone.

## Calendar (house rule)

- Month view: 7 columns, faint 1px day lines, weekends one tone step darker (`--calendar-weekend-bg`), today marked by a 1px raspberry line with its date in ink.
- Each day shows up to 4 pin thumbnails (40px wide, 2:3) with time + board name; "+3 more" beyond that.
- Days under the daily target show the count in `--muted` (e.g. "2 of 5"), so gaps are visible without colour shouting.
- Week view: boards down the left (180px column), days across, pins in cells → shows balance across boards.
- Unscheduled tray on the right (320px) — drag a pin onto a day.

## Studio (pin designer)

Three columns: template + image picker (280px) · live 2:3 preview (centre, largest thing on screen) · AI copy panel (384px). Each AI field shows its character count against the Pinterest limit (title 100, description 500) and offers 3–5 variants + "Regenerate". Overflowing on-image headline → warning on the field, not silent cropping.

## Words of the trade

Use "Scheduled for Tue 08:00", "Waiting for a slot", "Board paused", "Pinterest rejected the image (too small)", "Already pinned to this board 3 days ago" — never "Items", "Records", "Status OK".

## Accessibility checklist

- Text contrast ≥ 4.5:1 (all token pairs above pass on white/ground).
- Visible focus ring (`--focus-ring`) on every control; drag & drop has a keyboard alternative ("Move to…" menu).
- Every pin thumbnail has alt text (the pin's `alt_text` field).
- Touch targets ≥ 44px on phone.
- `prefers-reduced-motion`: no travel on drag/drop or entrances.
