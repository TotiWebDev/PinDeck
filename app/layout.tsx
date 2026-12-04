import type { Metadata } from "next";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "../design-system/tokens.css";
import "./globals.css";

export const metadata: Metadata = { title: "Boardcast Studio", description: "Design, schedule and publish Pinterest pins for a WordPress blog." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
