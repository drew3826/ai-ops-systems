"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Later build steps light these up (§11).
const ITEMS: { href: string; label: string; ready: boolean }[] = [
  { href: "/", label: "Dashboard", ready: false },
  { href: "/clients", label: "Clients", ready: true },
  { href: "/filming", label: "Filming load", ready: false },
  { href: "/calendar", label: "Calendar", ready: false },
  { href: "/timeline", label: "Timeline", ready: false },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto text-sm">
      {ITEMS.map((i) => {
        const on = i.href === "/" ? path === "/" : path.startsWith(i.href);
        if (!i.ready)
          return (
            <span key={i.href} title="Coming in a later build step" className="cursor-default whitespace-nowrap rounded-lg px-3 py-1.5 text-muted/60">
              {i.label}
            </span>
          );
        return (
          <Link key={i.href} href={i.href} className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium ${on ? "bg-brick text-cream" : "hover:bg-cream-dk"}`}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
