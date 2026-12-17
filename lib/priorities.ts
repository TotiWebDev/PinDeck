import { lead, peakMonths, type Lead } from "./season.ts";

/** Which boards need pins most, and which articles to make them from. Pure, so it is tested without a database. */
export type PBoard = { id: string; name: string; categories: string[]; priority: number };
export type PSched = { board_id: string; status: string; publish_at: string; outbound_clicks?: number | null };
export type PPost = {
  id: string; title: string; categories: string[]; board_ids: string[]; peak_months: number[] | null; published_at: string | null;
  pins: { id: string; schedules: PSched[] }[];
};
export type Pick = { post: PPost; drafts: number; season: Lead | null };
export type BoardPlan = {
  board: PBoard; upcoming: number; recent: number; share: number; gap: number;
  clicksPerPin: number | null; fits: number; ready: Pick[];
};

const DAY = 86_400_000;

/**
 * For each board: pins going out in the next 30 days against its fair share of them (weighted by board priority),
 * and the articles that fit it but were not pinned there in the last `repeatDays`, best first:
 * in or near their season, then ones with drafts waiting (quickest), then ones with no pins at all, then newest.
 * Boards furthest below their share come first.
 */
export function boardPlan(boards: PBoard[], posts: PPost[], now: Date, repeatDays: number): BoardPlan[] {
  const t = now.getTime(), today = now.toISOString().slice(0, 10);
  const in30 = new Date(t + 30 * DAY).toISOString(), ago30 = new Date(t - 30 * DAY).toISOString(), repeatSince = new Date(t - repeatDays * DAY).toISOString();
  // A category on most articles ("Destinations", "Asia") says nothing about which board an article fits
  const count = new Map<string, number>();
  for (const p of posts) for (const c of new Set(p.categories)) count.set(c, (count.get(c) ?? 0) + 1);
  const specific = (c: string) => c.length >= 4 && (count.get(c) ?? 0) <= posts.length / 2;
  const fits = (p: PPost, b: PBoard) => p.board_ids.includes(b.id) || p.categories.some((c) => b.categories.includes(c))
    || p.categories.some((c) => specific(c) && b.name.toLowerCase().includes(c.toLowerCase()));
  const ids = new Set(boards.map((b) => b.id)); // pins on boards that are switched off don't count towards the shares
  const all = posts.flatMap((p) => p.pins.flatMap((x) => x.schedules)).filter((s) => ids.has(s.board_id));
  const going = (s: PSched) => (s.status === "scheduled" || s.status === "publishing") && s.publish_at < in30;
  const total = all.filter(going).length, weight = boards.reduce((a, b) => a + Math.max(b.priority, 1), 0) || 1;

  return boards.map((board) => {
    const mine = all.filter((s) => s.board_id === board.id);
    const measured = mine.filter((s) => s.status === "published" && s.outbound_clicks != null);
    const upcoming = mine.filter(going).length;
    const share = (total * Math.max(board.priority, 1)) / weight;
    const pinnedHere = (p: PPost) => p.pins.some((x) => x.schedules.some((s) => s.board_id === board.id && s.status !== "failed" && (s.status !== "published" || s.publish_at >= repeatSince)));
    const fitting = posts.filter((p) => fits(p, board));
    const ready = fitting.filter((p) => !pinnedHere(p)).map((post): Pick => {
      const season = lead(peakMonths(post), today);
      return { post, season, drafts: post.pins.filter((x) => !x.schedules.some((s) => s.status !== "failed")).length };
    }).sort((a, b) =>
      Number(!a.season) - Number(!b.season) || Number(!a.drafts) - Number(!b.drafts) || Number(!!a.post.pins.length) - Number(!!b.post.pins.length)
      || (b.post.published_at ?? "").localeCompare(a.post.published_at ?? ""));
    return {
      board, upcoming, share, gap: Math.round(share - upcoming),
      recent: mine.filter((s) => s.status === "published" && s.publish_at >= ago30).length,
      clicksPerPin: measured.length ? measured.reduce((a, s) => a + (s.outbound_clicks ?? 0), 0) / measured.length : null,
      fits: fitting.length, ready,
    };
  }).sort((a, b) => b.gap - a.gap || a.upcoming - b.upcoming);
}
