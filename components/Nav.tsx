"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon.tsx";

const GROUPS: [string, [string, string, IconName][]][] = [
  ["Publish", [["/", "Today", "home"], ["/posts", "Posts and pins", "posts"], ["/what-to-pin", "What to pin", "pin"], ["/calendar", "Calendar", "calendar"], ["/history", "History", "history"]]],
  ["Set up", [["/boards", "Boards", "boards"], ["/templates", "Templates", "templates"], ["/settings", "Settings", "settings"], ["/pinterest-review", "Pinterest review", "check"]]],
];

/** `review`: drafted pins not yet scheduled, shown as a count on Posts. */
export function Nav({ review }: { review: number }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/posts" && (path.startsWith("/studio") || path.startsWith("/review"))));
  return (
    <nav className="nav" aria-label="Main">
      {GROUPS.map(([name, links]) => (
        <div className="group" key={name}>
          <span className="label">{name}</span>
          {links.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>
              <Icon name={icon} />{label}
              {href === "/posts" && review ? <span className="count" aria-label={`${review} pins to review`}>{review}</span> : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
