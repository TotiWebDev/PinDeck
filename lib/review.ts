/** What the Pinterest Standard access page checks, from settings, env and counts. Pure, so it is tested without a database. */
export type ReviewInput = {
  apiBase: string; appUrl: string; appId: boolean; appSecret: boolean; envToken: boolean;
  username: string | null; boards: number; published: number;
};
export type Check = { label: string; ok: boolean; fix: string };

export const isSandbox = (apiBase: string) => apiBase.includes("sandbox");

export function reviewChecks(i: ReviewInput): Check[] {
  const https = /^https:\/\/[^/]+$/.test(i.appUrl);
  return [
    { label: "The app is live on its own https address", ok: https, fix: "Set APP_URL in Vercel to the app’s address, like https://boardcast.example.com, with no slash at the end." },
    { label: "Pinterest app ID and secret are set", ok: i.appId && i.appSecret, fix: "Copy them from your app at developers.pinterest.com into PINTEREST_APP_ID and PINTEREST_APP_SECRET in Vercel." },
    { label: "Connected through Pinterest’s own login screen", ok: !!i.username && !i.envToken, fix: i.envToken
      ? "Remove PINTEREST_ACCESS_TOKEN in Vercel, then connect in Settings: the video must show Pinterest’s consent screen, which a pasted token skips."
      : "Settings → Connect Pinterest." },
    { label: "Boards synced", ok: i.boards > 0, fix: isSandbox(i.apiBase) ? "The sandbox starts with no boards: create one on the Boards page." : "Boards → Sync boards." },
    { label: "At least one pin published from the app", ok: i.published > 0, fix: "Schedule a pin a few minutes ahead and let it go out (or open it on the Calendar and press Publish now), so the video can show it on Pinterest and in History." },
  ];
}
