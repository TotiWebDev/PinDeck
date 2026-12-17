import { Flash } from "@/components/Flash.tsx";
import { db, must } from "@/lib/db.ts";
import { pinImagePath } from "@/lib/pinimage.ts";
import { waitingPins } from "@/lib/pipeline.ts";
import { ReviewQueue } from "./ReviewQueue.tsx";

/** Drafted pins one at a time: schedule, skip or delete. Skipped pins (?skip=) go to the back of the line. */
export default async function Review({ searchParams }: { searchParams: Promise<{ skip?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const skip = new Set((sp.skip ?? "").split(",").filter(Boolean));
  const waiting = await waitingPins();
  const boards = must(await db.from("boards").select("id, name").eq("active", true).order("name")) as { id: string; name: string }[];
  const pins = [...waiting.filter((p) => !skip.has(p.id)), ...waiting.filter((p) => skip.has(p.id))].map((p) => ({
    id: p.id, src: pinImagePath(p), title: p.title, description: p.description, alt: p.alt_text, postId: p.post_id, postTitle: p.posts.title, url: p.posts.url,
  }));
  return (
    <>
      <div className="head">
        <div>
          <h1>Review pins</h1>
          <p className="sub">One pin at a time · <kbd>S</kbd> schedule · <kbd>→</kbd> skip · <kbd>D</kbd> delete · <kbd>E</kbd> edit in Studio</p>
        </div>
      </div>
      <Flash sp={sp} />
      <ReviewQueue pins={pins} boards={boards} skipped={[...skip].filter((id) => waiting.some((p) => p.id === id))} />
    </>
  );
}
