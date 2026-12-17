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
          description: { type: "STRING", description: "Pinterest description, 300-480 characters including hashtags: first-person 'we' sentences, main keyword in the first sentence, 2-3 emojis, then 3-5 hashtags on the last line" },
          alt_text: { type: "STRING", description: "Describes the post's main photo for screen readers in plain words, max 200 characters, no emojis or hashtags" },
        },
        required: ["headline", "subline", "tagline", "title", "description", "alt_text"],
      },
    },
    board_ids: { type: "ARRAY", items: { type: "STRING" }, description: "Best matching board ids, best first" },
  },
  required: ["pins", "board_ids"],
};

/**
 * Gemini 3 models think before answering, and their default level can take most of a minute.
 * Pin copy needs little of it; Gemini 2.5 Flash models take a budget of 0 instead.
 */
export function thinkingFor(model: string): Record<string, unknown> | undefined {
  if (/^gemini-(?:[3-9]|\d\d)/.test(model)) return { thinkingLevel: "LOW" };
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
  return undefined;
}

/** One generateContent call, with low thinking; if the model refuses that setting, asked again without it. Logs how long it took. */
async function generate(contents: unknown, config: Record<string, unknown>) {
  const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
  const thinking = thinkingFor(model);
  const call = (withThinking: boolean) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({ contents, generationConfig: { ...config, ...(withThinking && thinking ? { thinkingConfig: thinking } : {}) } }),
  });
  const started = Date.now();
  let res = await call(true);
  let json = await res.json();
  if (res.status === 400 && thinking && /think/i.test(json.error?.message ?? "")) { res = await call(false); json = await res.json(); }
  console.log(`gemini ${model} ${res.status} in ${Date.now() - started} ms`);
  if (res.status === 429) throw new Error("Gemini free-tier limit reached; try again later (daily quota resets at midnight Pacific).");
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json.error?.message ?? "request failed"}`);
  return (json.candidates?.[0]?.content?.parts?.[0]?.text ?? "") as string;
}

/** What Gemini reads about a post: title, link, categories, meta description, section headings and the opening 500 words (less to read, faster answers). */
export function postBrief(post: Pick<Post, "title" | "url" | "categories" | "excerpt" | "content_text" | "headings">) {
  const words = (post.content_text ?? "").split(/\s+/).filter(Boolean);
  return [
    `Post title: ${post.title}`,
    `Post URL: ${post.url}`,
    `Categories: ${post.categories.join(", ")}`,
    post.excerpt ? `Meta description: ${post.excerpt}` : "",
    post.headings?.length ? `Section headings (the whole article's outline; use them for angles beyond the opening):\n${post.headings.map((h) => (h.startsWith("  ") ? "  - " : "- ") + h.trim()).join("\n")}` : "",
    `Opening of the post (first 500 words${words.length > 500 ? ` of ${words.length}` : ""}):`,
    words.slice(0, 500).join(" "),
  ].filter(Boolean).join("\n");
}

/** One call per post (not per pin) to stay inside the free tier's daily request limit. */
/** `hint`: the author's own steer for a rewrite ("more playful"), from Studio. */
export async function writeCopy(post: Post, boards: Board[], count: number, voice: string, hint = ""): Promise<CopyResult> {
  const prompt = `You write Pinterest pins for a travel blog post. Voice: ${voice}
Write ${count} different pin variations for the post below. Each variation must use a different angle
(e.g. itinerary, tips, list, question) so they work as fresh pins on different boards.

Descriptions (Pinterest search reads them, so they carry the SEO):
- Write as the authors, Toti and Ale, in "we" for what they did together ("We stayed...", "we loved..."). Speak to the reader as "you".
- Put the main keyword (place + topic, e.g. "Vijitt Resort Phuket review") in the first sentence, and 1-2 natural variations later.
- Only mention experiences, opinions and details that are in the post details below. Never invent any.
- Contractions, British English, warm and direct, like telling a friend. Medium sentences, no semicolons, no em dashes.
- 2-3 emojis that fit the content (e.g. 🌴 🏝️ ✈️), placed inside or at the end of sentences, never stacked.
- End with a new line of 3-5 relevant hashtags, specific to general (e.g. #Phuket #ThailandTravel #TravelTips). These are required.
- Never use: hidden gem, must-visit, bucket list, breathtaking, magical, mesmerizing, unlock, delve, dive into, seamless, ultimate, in the heart of, explorers, visitors, travellers.
- Titles and on-image text: no emojis, no hashtags.
${hint ? `\nThe authors asked for this rewrite: "${hint}". Follow it, within the rules above (still never invent anything).\n` : ""}
Then pick up to ${count} boards from the list that fit the post best.

Boards (id: name — description):
${boards.map((b) => `${b.id}: ${b.name} — ${b.description}`).join("\n")}

${postBrief(post)}`;

  const text = await generate([{ role: "user", parts: [{ text: prompt }] }], { responseMimeType: "application/json", responseSchema: schema, temperature: 0.9 });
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
  const text = (await generate([{ role: "user", parts: [{ inline_data: { mime_type: image.type, data: image.data.toString("base64") } }, { text: prompt }] }], { temperature: 0.4 }))
    .trim().replace(/^["']|["']$/g, "");
  if (!text) throw new Error("Gemini returned no description for this photo.");
  return text.slice(0, 500);
}
