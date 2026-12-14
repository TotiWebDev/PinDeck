import { addDays, dayDiff, localDate, zonedToUtc } from "./time.ts";

export type PlanBoard = { id: string; dailyCap: number };
export type Busy = { boardId: string; postId: string; at: Date };
export type PlanInput = {
  pins: { id: string; postId: string }[];
  /** Eligible active boards, most relevant first. */
  boards: PlanBoard[];
  /** Everything already scheduled or published (from a few weeks back onward). */
  existing: Busy[];
  tz: string;
  slots: string[];
  dailyCap: number;
  minGapDays: number;
  /** Days before a board may get the same post again; 0 or unset = never. */
  boardRepeatDays?: number;
  from: Date;
  /** "Pick a time" / "Publish now": the first pin goes out exactly then, on the top board, whatever the gaps and caps say. */
  firstAt?: Date;
  horizonDays?: number;
};
export type Placement = { pinId: string; boardId: string; at: Date };

/**
 * Spread pins across boards and open slots:
 * one board per pin (a board without this post first; once all have it, the board that got it longest ago,
 * at least `boardRepeatDays` after its last pin of the post), at most `dailyCap` pins a day,
 * at most board.dailyCap per board a day, one pin per slot, and pins of the same post
 * at least `minGapDays` apart. Pins that cannot be placed are left out of the result.
 */
export function plan(input: PlanInput): Placement[] {
  const { tz, minGapDays } = input;
  const busy: Busy[] = [...input.existing];
  const out: Placement[] = [];
  const slots = [...input.slots].sort();
  const horizon = input.horizonDays ?? 365;
  const repeat = input.boardRepeatDays ?? 0;

  for (const pin of input.pins) {
    const same = busy.filter((b) => b.postId === pin.postId);
    const last = (id: string) => Math.max(...same.filter((b) => b.boardId === id).map((b) => b.at.getTime())); // -Infinity if unused
    const open = input.boards.filter((b) => b.dailyCap >= 1);
    const manual = !!input.firstAt && out.length === 0; // the person's own time beats the board-repeat rule
    const board = open.find((b) => last(b.id) === -Infinity)
      ?? (repeat > 0 || manual ? [...open].sort((a, b) => last(a.id) - last(b.id))[0] : undefined);
    if (!board) continue;
    const boardDays = same.filter((b) => b.boardId === board.id).map((b) => localDate(b.at, tz));

    if (manual) {
      const p = { pinId: pin.id, boardId: board.id, at: input.firstAt! };
      out.push(p);
      busy.push({ boardId: board.id, postId: pin.postId, at: p.at });
      continue;
    }

    const from = input.firstAt ?? input.from;
    const postDays = () => busy.filter((b) => b.postId === pin.postId).map((b) => localDate(b.at, tz));
    let placed: Date | undefined;
    const start = localDate(from, tz);
    for (let i = 0; i <= horizon && !placed; i++) {
      const day = addDays(start, i);
      if (postDays().some((d) => Math.abs(dayDiff(d, day)) < minGapDays)) continue;
      if (boardDays.some((d) => Math.abs(dayDiff(d, day)) < repeat)) continue;
      const onDay = busy.filter((b) => localDate(b.at, tz) === day);
      if (onDay.length >= input.dailyCap) continue;
      if (onDay.filter((b) => b.boardId === board.id).length >= board.dailyCap) continue;
      for (const time of slots) {
        const at = zonedToUtc(day, time, tz);
        if (at <= from) continue;
        if (onDay.some((b) => b.at.getTime() === at.getTime())) continue;
        placed = at;
        break;
      }
    }
    if (!placed) continue;
    out.push({ pinId: pin.id, boardId: board.id, at: placed });
    busy.push({ boardId: board.id, postId: pin.postId, at: placed });
  }
  return out;
}
