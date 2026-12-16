# PinDeck design system — master

Source of truth for every screen. Tokens live in [`tokens.css`](tokens.css) (primitive → semantic → component). Page-specific overrides go in `design-system/pages/<page>.md` when needed.

## Idea

Boardcast Studio is a work tool full of pictures: pins are colourful 2:3 images. The look is an **accent ladder**: white cards with a 1px edge on a ground tinted one step toward raspberry (`#fbf8f9`), white bordered inputs, pill buttons. Full raspberry (`#b8336a`) only on small marks: the one filled button style (Create pins, Save, Add to schedule), the active nav icon, counts and the scheduled figure. Its pale tints carry the areas: active nav row, the auto-draft note, scheduled tags, open calendar days. It is our own brand colour, never Pinterest's red or logo.

Signature elements: **the pin as the unit of everything** (real 2:3 renders in lists, calendar and editor) and **the four steps to publication** (`components/Steps.tsx`): Add an article → Pick photos and words → Choose boards and times → Confirm and schedule.

## Style

- Radii: cards 16px, inner boxes 12px, controls 10px, buttons and chips fully round.
- Cards: white with a 1px `--border`; no shadows at rest (only dialogs, menus and the text bar float). Inputs are white with a 1px `--control` border. Secondary buttons are white with a 1px border; tabs are a segmented grey track with a white active pill.
- KPIs sit in one card split by hairlines: grey label, 24px figure, grey caption. No icons on KPIs. Colour on the figure only when it means something (scheduled in raspberry, failed in red when above zero).
- Labels are 12px sentence case grey; field labels 14px/500 in ink. No uppercase tracked labels.
- Shell is an open plane: sidebar and top bar on the page ground, divided by hairlines, no blur.
- Status is always word + dot + tint (`.tag`), never colour alone.

## Type

DM Sans 400–700, tabular figures throughout. 24 page title · 16 section · 24 KPI · 14 body · 12 small and labels.

## Shell

Sidebar (240px, on the ground, 32px rows on a 34px pitch): logo, the **Create pins** button, nav in two groups (Publish: Today, Posts and pins with a count of pins to review, Calendar, History; Set up: Boards, Templates, Settings). Top bar: pill search, timezone chip, Pinterest account chip with a green or red dot, log out. Phone: the sidebar becomes a top strip with a scrolling nav.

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

## Calendar

KPI cards for the month, a month grid of rounded day cells (pin thumbnails, "2/4" against the daily aim, today's date in a raspberry circle), and a selected-day panel listing each pin's time, board and status; selecting a pin opens Move (day, time, board) above it.

## Pin editor (Studio)

Pin tabs; "Pin image · from your page" photo picker (every photo found on the article, plus Upload); headline, subline, title, description, alt text, template; a sticky live preview that re-renders as you type. Steps 3–4 are one form: pins, boards with "Suggested" badges and when, then a summary with the publishing confirmation (two required ticks) before "Add to schedule".

## Words of the trade

Use "Scheduled for Tue 08:00", "Waiting for a slot", "Board paused", "Pinterest rejected the image (too small)", "Already pinned to this board 3 days ago" — never "Items", "Records", "Status OK".

## Accessibility checklist

- Text contrast ≥ 4.5:1 (all token pairs above pass on white/ground).
- Visible focus ring (`--focus-ring`) on every control; drag & drop has a keyboard alternative ("Move to…" menu).
- Every pin thumbnail has alt text (the pin's `alt_text` field).
- Touch targets ≥ 44px on phone.
- `prefers-reduced-motion`: no travel on drag/drop or entrances.
