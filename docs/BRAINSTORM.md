# PinDeck — brainstorm

Status: draft for discussion (2026-12-01). Nothing here is built yet.

## 1. One-line pitch

Paste a piece of content (a blog post URL, an article, product page), get a set of on-brand Pinterest pins with AI-written titles, descriptions and on-image text, and let PinDeck spread them across every board of the account on a calendar, publish them on time, and keep a record of what went out.

## 2. The core loop

```
Content in  →  Pins designed  →  Copy written (Gemini)  →  Boards assigned  →  Calendar slots  →  Published  →  Logged
```

Every feature below serves one step of that loop. Anything that doesn't is out of v1.

## 3. Functions

### 3.1 Content intake
- Paste a URL → fetch the page, extract title, headings, main text, images, canonical link (the pin's destination URL).
- Or paste raw text + upload images.
- One "content item" = one source URL. It can produce many pins (variations).
- Duplicate guard: warn when the same URL already has pins scheduled or published.

### 3.2 Pin designer (standardised templates)
- **Templates, not a free canvas.** A small set of fixed layouts at Pinterest's 2:3 (1000 × 1500 px):
  1. Photo full-bleed + text band (top or bottom)
  2. Split: photo top, solid colour block with headline below
  3. Collage (2–3 photos) + headline strip
  4. Text-only (big headline on brand colour) — for listicles / quotes
  5. Numbered list pin ("7 things…") — the number is content, not decoration
- **Brand kit** applied to every template: 2 fonts, 3–4 colours, logo/URL footer, safe margins.
- Each template has named slots: `headline`, `subline`, `image[0..n]`, `cta`, `footer_url`. Gemini fills text slots; the user swaps images and can override any text.
- **Variations:** one content item → N pins (different template × different image × different headline). Pinterest rewards fresh pins, so variations are the main way one post reaches many boards.
- Render: HTML/CSS templates → PNG with a headless browser (Playwright) or `satori`. Same template code drives the live preview and the exported image, so what you see is what is posted.
- Text-fit rule: headline auto-shrinks within a min/max size; if it still overflows, flag it instead of cutting it.

### 3.3 AI copy (Gemini free API)
For each pin Gemini returns structured JSON:

| Field | Limit | Notes |
|---|---|---|
| `title` | ≤ 100 chars (Pinterest max) | keyword first |
| `description` | ≤ 500 chars (Pinterest max) | natural sentences, 2–3 keywords, no hashtag spam |
| `overlay_headline` | ≤ ~40 chars | goes on the image |
| `overlay_subline` | ≤ ~60 chars | optional |
| `alt_text` | ≤ 500 chars | accessibility |
| `board_suggestions` | ranked board ids | from the account's real board list |

- Use a Flash / Flash-Lite model (free tier) with JSON response schema so output is always parseable.
- Send the page text + the board names/descriptions; optionally the chosen image (Gemini is multimodal) so the description matches the picture.
- Generate 3–5 variants per field; user picks or edits. "Regenerate" per field.
- Per-account "voice" prompt (tone, language, banned words) stored once.
- Queue + retry with backoff — free-tier limits are per project and per day (reset midnight Pacific), so bulk generation must be throttled and resumable.
- Caveat: on Gemini's free tier Google may use prompts to improve its products. Fine for public blog content; don't send private data.

### 3.4 Boards
- OAuth connect a Pinterest account → pull **all boards** (and board sections).
- Per-board settings: active/paused, topic keywords, max pins per day, weight (priority).
- Board matching: Gemini suggests boards per pin from board names + descriptions; user confirms. Store the mapping so similar content learns from past choices (simple: reuse the last boards picked for the same category/tag).

### 3.5 Distribution engine (the "spread")
Input: a set of pins + their eligible boards. Output: a schedule.
Rules (all configurable, sensible defaults):
- Daily cap per account (e.g. 5–15 pins/day) and per board.
- Time slots per day (e.g. 08:00, 12:30, 20:00 in the account's timezone).
- Same URL: minimum gap between pins (e.g. 2 days) and never the same image to two boards on the same day.
- Round-robin across eligible boards, weighted by board priority, most relevant board first.
- "Fill the calendar" button: auto-place unscheduled pins into the next free slots.
- Re-runnable: dragging a pin on the calendar just moves it; the engine only fills gaps.

### 3.6 Calendar
- Month and week views; each slot shows the pin thumbnail, board name, status colour.
- Drag & drop to reschedule, click to edit.
- Filters: board, content item, status.
- Side tray: "Unscheduled" pins waiting to be placed.
- Gaps visible at a glance (days with fewer pins than the target).

### 3.7 Publishing
- A scheduler (cron every minute) picks due pins and calls `POST /v5/pins` with board id, title, description, link, alt text, image.
- Pinterest API has no "publish later" for us to lean on, so PinDeck owns the scheduling.
- Status machine: `draft → scheduled → publishing → published | failed`.
- Failures: retry 3× with backoff, then mark failed with the API error shown; one-click retry.
- Store the returned Pinterest pin id + URL.

### 3.8 Publish log / history
- Every publish attempt logged: when, board, pin id, link, status, error.
- History view: table of published pins, searchable by URL/board/date.
- "Already published" check feeds back into the distribution engine (no repeats).
- Later (v2): pull pin analytics (impressions, saves, outbound clicks) and show which template/headline wins.

## 4. Screens

| Screen | Question it answers | Main parts |
|---|---|---|
| **Today** (home) | What goes out today, and did yesterday's work? | Today's queue (thumbnails + times + boards), failed items, unscheduled count, "Fill calendar" action |
| **Content** | What content do I have and how many pins each? | List of content items, pins per item, published/scheduled counts, "New from URL" |
| **Studio** (pin designer) | Does this pin look right and say the right thing? | Left: template + image picker. Centre: live 2:3 preview. Right: AI copy fields with variants + regenerate |
| **Calendar** | Is the next month full and balanced across boards? | Month/week grid, unscheduled tray, filters |
| **Boards** | Which boards get pins, how often? | Board list with caps, weights, pins scheduled next 30 days, last pinned |
| **History** | What did we publish and did anything fail? | Log table, filters, retry |
| **Settings** | Account, brand kit, AI voice, schedule rules | Pinterest connection, Gemini key, timezone, slots, caps |

## 5. Data model (minimal)

```
account        id, pinterest_user, tokens(enc), timezone, daily_cap, slots[]
board          id, account_id, pinterest_board_id, name, description, active, weight, daily_cap
brand_kit      id, account_id, fonts, colours, logo, footer_text
template       id, name, layout_html, slots_schema
content_item   id, url, title, extracted_text, images[], created_at
pin            id, content_item_id, template_id, slot_values(json), image_png_url,
               title, description, alt_text, link, status
schedule       id, pin_id, board_id, publish_at, status, attempts
publish_log    id, schedule_id, at, status, pinterest_pin_id, error
```

## 6. Suggested stack (smallest that does the job)

- **Next.js** (UI + API routes) on Vercel, or any Node host.
- **Supabase**: Postgres for the tables above, Storage for rendered PNGs, Auth for login, `pg_cron` or a Vercel cron for the publish job.
- **Rendering**: HTML templates → PNG via Playwright (or `satori` + `resvg` to stay serverless).
- **Gemini**: `@google/genai` SDK, Flash/Flash-Lite, JSON schema output.
- **Pinterest**: REST API v5 with OAuth; scopes `boards:read`, `boards:write`, `pins:read`, `pins:write`.

## 7. Risks to settle first

1. **Pinterest API access tier.** New apps start in *Trial* access: about 1000 requests/day and pins created there are visible only to the creator. Real publishing needs *Standard* access, which Pinterest grants after an app review (a demo video). Apply early — it gates the whole product.
2. **Gemini free-tier limits** are per project, per model and change often; design generation as a throttled queue.
3. **Spam signals.** Pinning the same link to many boards fast looks spammy. The distribution rules (gaps, caps, fresh variations) exist to prevent that.
4. **Fonts/images licensing** for pin templates — use your own photos or properly licensed ones.

## 8. v1 scope vs later

**v1:** one Pinterest account, URL intake, 4–5 templates + brand kit, Gemini copy, board sync, auto-distribute, calendar with drag, cron publishing, history log.

**Later:** multiple accounts, pin analytics and winner detection, bulk import from sitemap/RSS, AI image generation, team roles, board sections, A/B headline tests.

## 9. Open questions for you

1. "We can work on them on my existing one" — what is the existing one? Pin templates you already use (Canva/Figma/Photoshop files), an existing app/codebase, or an existing Pinterest account/brand kit? If it's templates, send a few and I'll turn them into the v1 template set.
2. One Pinterest account or several (e.g. one per blog)?
3. Where does content come from — your WordPress blog posts only, or anything?
4. Should PinDeck publish fully automatically, or require an "approve" step per pin/day?
5. Do you already have a Pinterest developer app (Trial or Standard access)?

## 10. Design system

See [`design-system/MASTER.md`](../design-system/MASTER.md) and [`design-system/tokens.css`](../design-system/tokens.css).
