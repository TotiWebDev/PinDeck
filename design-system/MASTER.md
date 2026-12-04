# PinDeck design system — master

Source of truth for every screen. Tokens live in [`tokens.css`](tokens.css) (primitive → semantic → component). Page-specific overrides go in `design-system/pages/<page>.md` when needed.

## Idea

Boardcast Studio is a work tool full of pictures: pins are colourful 2:3 images. The look is a **pinboard**: white rounded cards on a pale grey ground, grey filled controls, pill buttons, masonry grids of article photos. Raspberry (`#b8336a`) is the one main action (Create pins, Save, Add to schedule) and the selected state (active nav, chosen photo, current step). It is our own brand colour, never Pinterest's red or logo.

Signature elements: **the pin as the unit of everything** (real 2:3 renders in lists, calendar and editor) and **the four steps to publication** (`components/Steps.tsx`): Add an article → Pick photos and words → Choose boards and times → Confirm and schedule.

## Style

- Radii: cards 24px, inner boxes 18px, controls 14px, buttons and chips fully round.
- Cards: white with a 1px `--border`; no shadows at rest. Controls are filled (`--raised`), bordered only on hover and focus.
- Small uppercase labels (11px, tracked) name fields, KPI cards and panels; headings are bold sentence case.
- Status is always word + dot + tint (`.tag`), never colour alone.

## Type

DM Sans 400–700. 28 page title · 18 section · 28 KPI · 15 body · 13 small · 11 label.

## Shell

Sidebar (248px, white): logo, the **Create pins** button, nav in two groups (Publish: Today, Posts and pins with a count of pins to review, Calendar, History; Set up: Boards, Templates, Settings). Top bar: pill search, timezone chip, Pinterest account chip with a green or red dot, log out. Phone: the sidebar becomes a top strip with a scrolling nav.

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
