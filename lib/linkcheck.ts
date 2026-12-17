/** Whether an answer from the article's server means the article is gone or broken (403 and 429 are often bot blocks, so they pass). */
export const brokenStatus = (status: number) => status === 404 || status === 410 || status >= 500;

/**
 * Just before a pin goes out: the article it links to must load. Throws a readable reason otherwise,
 * so the publish run holds the pin (retried later, then failed with an alert) instead of posting a dead link.
 */
export async function checkLink(url: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "Mozilla/5.0 (compatible; BoardcastStudio link check)" } });
  } catch (e) {
    const why = e instanceof Error && e.name === "TimeoutError" ? "no answer in 15 s" : "it didn’t load";
    throw new Error(`Held: the article link failed (${why}): ${url}`);
  }
  await res.body?.cancel(); // only the status matters
  if (brokenStatus(res.status)) throw new Error(`Held: the article link answered ${res.status}${res.status === 404 || res.status === 410 ? " (page not found)" : " (server error)"}: ${url}`);
}
