import { pinImagePath } from "./pinimage.ts";
import { fmt, localDate } from "./time.ts";

/** Columns a schedule row needs for the pin dialog. */
export const ITEM_SEL = "id, publish_at, status, board_id, error, pinterest_pin_id, published_at, boards(name), pins(id, title, description, alt_text, updated_at, post_id, posts(url))";
export type ItemRow = {
  id: string; publish_at: string; status: string; board_id: string; error: string | null; pinterest_pin_id: string | null; published_at: string | null;
  boards: { name: string }; pins: { id: string; title: string; description: string; alt_text: string; updated_at: string; post_id: string; posts: { url: string } };
};
export type Item = {
  id: string; src: string; status: string; date: string; time: string; when: string; board: string; boardName: string;
  title: string; description: string; alt: string; url: string; postId: string; error: string | null; pinUrl: string | null; publishedWhen: string | null;
};

export const hm = (iso: string, tz: string) => fmt(iso, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function toItem(r: ItemRow, tz: string): Item {
  return {
    id: r.id, src: pinImagePath(r.pins), status: r.status, date: localDate(new Date(r.publish_at), tz), time: hm(r.publish_at, tz), when: fmt(r.publish_at, tz),
    board: r.board_id, boardName: r.boards.name, title: r.pins.title, description: r.pins.description, alt: r.pins.alt_text, url: r.pins.posts.url, postId: r.pins.post_id,
    error: r.error, pinUrl: r.pinterest_pin_id ? `https://www.pinterest.com/pin/${r.pinterest_pin_id}/` : null,
    publishedWhen: r.published_at ? fmt(r.published_at, tz) : null,
  };
}
