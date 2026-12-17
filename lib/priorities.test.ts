import { test } from "node:test";
import assert from "node:assert/strict";
import { boardPlan, type PPost } from "./priorities.ts";

const now = new Date("2026-12-17T10:00:00Z");
const soon = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();
const post = (id: string, categories: string[], extra: Partial<PPost> = {}): PPost =>
  ({ id, title: id, categories, board_ids: [], peak_months: [], published_at: "2026-01-01", pins: [], ...extra });

test("the board furthest below its share comes first, with fitting articles not pinned there recently", () => {
  const boards = [
    { id: "sl", name: "P&S - Sri Lanka", categories: [], priority: 2 },
    { id: "sea", name: "Southeast Asia Epic Destinations", categories: ["Vietnam"], priority: 2 },
  ];
  const busy = { id: "x", schedules: [1, 2, 3, 4].map((d) => ({ board_id: "sl", status: "scheduled", publish_at: soon(d) })) };
  const posts = [
    post("kandy", ["Destinations", "Asia", "Sri Lanka"], { pins: [busy] }),                 // fits Sri Lanka by name, already pinned there
    post("ella", ["Destinations", "Asia", "Sri Lanka"]),                                     // fits Sri Lanka by name, free
    post("hanoi", ["Destinations", "Asia", "Vietnam"]),                                      // fits SE Asia by mapped category
    post("hoi-an", ["Destinations", "Asia", "Vietnam"], { pins: [{ id: "d", schedules: [] }] }), // has a draft waiting: first
    post("bali", ["Destinations", "Asia", "Indonesia"], { board_ids: ["sea"] }),             // Gemini picked the board
    post("dubai", ["Destinations", "UAE"]),                                                  // fits neither ("Destinations" is too broad)
  ];
  const [first, second] = boardPlan(boards, posts, now, 30);
  assert.equal(first.board.id, "sea");
  assert.equal(first.upcoming, 0);
  assert.equal(first.gap, 2); // 4 pins going out, equal share 2 each
  assert.deepEqual(first.ready.map((r) => r.post.id), ["hoi-an", "hanoi", "bali"]);
  assert.equal(first.ready[0].drafts, 1);
  assert.equal(second.board.id, "sl");
  assert.equal(second.gap, -2);
  assert.deepEqual(second.ready.map((r) => r.post.id), ["ella"]);
});

test("in-season articles come before drafts; old published pins free the board again", () => {
  const boards = [{ id: "b", name: "Thailand", categories: ["Thailand"], priority: 1 }];
  const posts = [
    post("draft", ["Thailand"], { pins: [{ id: "d", schedules: [] }] }),
    post("winter", ["Thailand"], { peak_months: [12, 1, 2] }),
    post("old", ["Thailand"], { pins: [{ id: "o", schedules: [{ board_id: "b", status: "published", publish_at: "2026-09-01T00:00:00Z", outbound_clicks: 6 }] }] }),
  ];
  const [plan] = boardPlan(boards, posts, now, 30);
  assert.deepEqual(plan.ready.map((r) => r.post.id).slice(0, 2), ["winter", "draft"]);
  assert.ok(plan.ready.some((r) => r.post.id === "old"));
  assert.equal(plan.clicksPerPin, 6);
});
