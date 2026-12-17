import { notFound } from "next/navigation";
import { Flash } from "@/components/Flash.tsx";
import { FALLBACK } from "@/components/PinLayout.tsx";
import { TemplateEditor } from "@/app/(app)/studio/[postId]/PinBuilder.tsx";
import { db, getSettings, type Post, type Template } from "@/lib/db.ts";

/** A template in the editor ("new" starts from the plain layout), previewed with the newest article that has photos. */
export default async function EditTemplate({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  // One round of queries in parallel: each sequential await is a trip to the database
  const [sp, s, tRes, postRes] = await Promise.all([
    searchParams, getSettings(),
    id === "new" || !/^[0-9a-f-]{36}$/i.test(id) ? null : db.from("templates").select("*").eq("id", id).maybeSingle(),
    db.from("posts").select("url, image_url, images").not("image_url", "is", null).order("published_at", { ascending: false }).limit(1),
  ]);
  const t = (tRes?.data ?? null) as Template | null;
  if (id !== "new" && !t) notFound();
  const post = postRes.data?.[0] as Pick<Post, "url" | "image_url" | "images"> | undefined;
  const photos = [...new Set([post?.image_url, ...(post?.images ?? [])].filter((x): x is string => !!x))];
  const url = post?.url ?? process.env.WP_URL ?? "https://example.com";
  return (
    <>
      <Flash sp={sp} />
      <TemplateEditor key={id} host={new URL(url).hostname.replace(/^www\./, "")} url={url} photos={photos} brand={s.brand_colors ?? []}
        boxes={t?.boxes.length ? t.boxes : FALLBACK}
        tpl={{ id: t?.id ?? "", name: t?.name ?? "", active: t?.active ?? true, background_url: t?.background_url ?? null, font_url: t?.font_url ?? null }} />
    </>
  );
}
