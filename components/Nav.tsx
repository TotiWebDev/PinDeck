"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/", "Today"], ["/posts", "Posts"], ["/calendar", "Calendar"], ["/boards", "Boards"], ["/history", "History"], ["/templates", "Templates"], ["/settings", "Settings"]];

export function Nav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/posts" && path.startsWith("/studio")));
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map(([href, label]) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}
