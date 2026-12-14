import type { Board, Post } from "./db.ts";

export type PinCopy = { headline: string; subline: string; tagline: string; title: string; description: string; alt_text: string };
export type CopyResult = { pins: PinCopy[]; board_ids: string[] };

const schema = {
  type: "OBJECT",
  properties: {
    pins: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          headline: { type: "STRING", description: "On-image headline, max 40 characters" },
          subline: { type: "STRING", description: "On-image supporting line, max 60 characters" },
          tagline: { type: "STRING", description: "Very short on-image extra line, max 25 characters: the exact place or a qualifier, e.g. 'In Hiriketiya', 'Italy', 'A local's guide'" },
          title: { type: "STRING", description: "Pinterest pin title, max 100 characters, main keyword first" },
          description: { type: "STRING", description: "Pinterest description, 200-480 characters, natural sentences, 2-3 keywords, no hashtags" },
          alt_text: { type: "STRING", description: "Describes the post's main photo for screen readers, max 200 characters" },
        },
        required: ["headline", "subline", "tagline", "title", "description", "alt_text"],
      },
    },
    board_ids: { type: "ARRAY", items: { type: "STRING" }, description: "Best matching board ids, best first" },
  },
  required: ["pins", "board_ids"],
};

/** One call per post (not per pin) to stay inside the free tier's daily request limit. */
export async function writeCopy(post: Post, boards: Board[], count: number, voice: string): Promise<CopyResult> {
  const prompt = `You write Pinterest pins for a travel blog post. Voice: ${voice}
Write ${count} different pin variations for the post below. Each variation must use a different angle
(e.g. itinerary, tips, list, question) so they work as fresh pins on different boards.
Then pick up to ${count} boards from the list that fit the post best.

Boards (id: name — description):
${boards.map((b) => `${b.id}: ${b.name} — ${b.description}`).join("\n")}

Post title: ${post.title}
Post URL: ${post.url}
Categories: ${post.categories.join(", ")}
Post text (truncated):
${post.content_text.slice(0, 12000)}`;

  const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.9 },
    }),
  });
  const json = await res.json();
  if (res.status === 429) throw new Error("Gemini free-tier limit reached; try again later (daily quota resets at midnight Pacific).");
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json.error?.message ?? "request failed"}`);
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned no text (blocked or empty response).");
  const out = JSON.parse(text) as CopyResult;
  const valid = new Set(boards.map((b) => b.id));
  return {
    pins: out.pins.slice(0, count).map((p) => ({
      headline: p.headline.slice(0, 60), subline: p.subline.slice(0, 80), tagline: (p.tagline ?? "").slice(0, 40), title: p.title.slice(0, 100),
      description: p.description.slice(0, 500), alt_text: p.alt_text.slice(0, 500),
    })),
    board_ids: out.board_ids.filter((id) => valid.has(id)),
  };
}

/** Alt text written from the photo itself (Gemini looks at the image); the article title helps name the place. */
export async function describePhoto(image: { data: Buffer; type: string }, title: string): Promise<string> {
  const prompt = `Write alt text for this photo, used on a Pinterest pin for the travel article "${title}".
Describe what is actually visible: place, subject, light, mood. Name the place only if the photo or title makes it clear.
One or two plain sentences, at most 200 characters. No "image of" or "photo of", no hashtags, no emoji.`;
  const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: image.type, data: image.data.toString("base64") } }, { text: prompt }] }],
      generationConfig: { temperature: 0.4 },
    }),
  });
  const json = await res.json();
  if (res.status === 429) throw new Error("Gemini free-tier limit reached; try again later (daily quota resets at midnight Pacific).");
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json.error?.message ?? "request failed"}`);
  const text = (json.candidates?.[0]?.content?.parts?.[0]?.text ?? "").trim().replace(/^["']|["']$/g, "");
  if (!text) throw new Error("Gemini returned no description for this photo.");
  return text.slice(0, 500);
}
