import { allRows, db, getSettings, must, type Board } from "@/lib/db.ts";
import { Submit } from "@/components/Submit.tsx";
import { fmt } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { addBoard, syncPinterestBoards, updateBoard } from "@/app/actions.ts";

export default async function Boards({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const boards = must(await db.from("boards").select("*").order("name")) as Board[];
  const now = new Date().toISOString();
  const upcoming = must(await db.from("schedules").select("board_id").eq("status", "scheduled").gte("publish_at", now).lt("publish_at", new Date(Date.now() + 30 * 86_400_000).toISOString()));
  const last = must(await db.from("schedules").select("board_id, published_at").eq("status", "published").order("published_at", { ascending: false }).limit(1000));
  const cats = [...new Set(must(await allRows((from, to) => db.from("posts").select("categories").order("id").range(from, to))).flatMap((p) => p.categories as string[]))].sort();

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Boards</h1>
          <span className="muted">{boards.length} boards · {boards.filter((b) => b.active).length} receiving pins · posts go first to boards that list their WordPress category</span>
        </div>
        <div className="row">
          <form action={addBoard} className="row">
            <input name="name" aria-label="New board name" placeholder="New board name" maxLength={50} required />
            <Submit pending="Creating…" className="btn">Create board</Submit>
          </form>
          <form action={syncPinterestBoards}><Submit pending="Syncing…" className="btn primary">Sync boards from Pinterest</Submit></form>
        </div>
      </div>
      <Flash sp={sp} />
      {cats.length ? <p className="small muted" style={{ margin: 0 }}>Your WordPress categories: {cats.join(", ")}</p> : null}
      <div className="card scroll">
        <table>
          <thead><tr><th>Board</th><th>WordPress categories (comma-separated)</th><th>Max a day</th><th>Priority</th><th className="num">Next 30 days</th><th>Last pin</th><th>Pinning</th><th></th></tr></thead>
          <tbody>
            {boards.map((b) => {
              const lastPin = last.find((l) => l.board_id === b.id)?.published_at;
              const f = `board-${b.id}`;
              return (
                <tr key={b.id} style={{ color: b.active ? undefined : "var(--muted)" }}>
                  <td><strong style={{ fontWeight: 500 }}>{b.name}</strong><form id={f} action={updateBoard}><input type="hidden" name="board_id" value={b.id} /></form></td>
                  <td><input form={f} name="categories" aria-label={`Categories for ${b.name}`} defaultValue={b.categories.join(", ")} style={{ width: "100%", minWidth: 200 }} /></td>
                  <td><input form={f} name="daily_cap" type="number" min={1} max={20} aria-label={`Max pins a day on ${b.name}`} defaultValue={b.daily_cap} style={{ width: 64 }} /></td>
                  <td><select form={f} name="priority" aria-label={`Priority of ${b.name}`} defaultValue={b.priority}><option value={3}>High</option><option value={2}>Normal</option><option value={1}>Low</option></select></td>
                  <td className="num">{upcoming.filter((u) => u.board_id === b.id).length}</td>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{lastPin ? fmt(lastPin, s.tz, { day: "numeric", month: "short" }) : "—"}</td>
                  <td><input form={f} type="checkbox" name="active" aria-label={`Pin to ${b.name}`} defaultChecked={b.active} /></td>
                  <td><button form={f} className="btn sm">Save</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!boards.length ? <p className="muted" style={{ padding: 16 }}>No boards yet. Connect Pinterest in Settings, then sync.</p> : null}
      </div>
    </>
  );
}
