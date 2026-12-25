// The frame around every signed-in page. A rail on wide screens, a tab bar on
// phones, and one search that reaches everything from anywhere.
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  Bell, CalendarDays, Clapperboard, Landmark, Menu, Moon, Search, Users, UtensilsCrossed, type LucideIcon,
} from "lucide-react";
import "./shell.css";
import { AccountMenu } from "@/components/account-menu";
import { CommandPalette, openPalette } from "@/components/command-palette";
import { useAuth } from "@/hooks/use-auth";
import { useDaySync } from "@/lib/day-store";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

interface Item { href: string; label: string; short?: string; Icon: LucideIcon }

const MAIN: Item[] = [
  { href: "/", label: "Today", Icon: CalendarDays },
  { href: "/films", label: "Films and TV", short: "Films", Icon: Clapperboard },
  { href: "/dining", label: "Dining", Icon: UtensilsCrossed },
  { href: "/places", label: "Places", Icon: Landmark },
];
const MORE: Item[] = [
  { href: "/evening", label: "Plan an evening", Icon: Moon },
  { href: "/watch", label: "Table Watch", Icon: Bell },
  { href: "/social", label: "Social", Icon: Users },
];

export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
        <rect x="1" y="5" width="6" height="10" rx="1.5" fill="currentColor" opacity=".45" />
        <rect x="8.5" y="5" width="2" height="10" rx="1" className="brand-now" />
        <rect x="12" y="5" width="7" height="10" rx="1.5" fill="currentColor" />
      </svg>
      Screening Room
    </span>
  );
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function AppShell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const { user } = useAuth();
  useDaySync(user?.id);
  const on = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

  const link = ({ href, label, Icon }: Item) => (
    <Link key={href} href={href} className="rail-link" aria-current={on(href) ? "page" : undefined}>
      <Icon size={18} strokeWidth={1.5} aria-hidden /> {label}
    </Link>
  );

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>

      <aside className="rail">
        <Link href="/" className="rail-brand"><Brand /></Link>
        <button className="rail-search" onClick={openPalette}>
          <Search size={16} strokeWidth={1.5} aria-hidden /> Search
          <kbd>{isMac ? "⌘" : "Ctrl"} K</kbd>
        </button>
        <nav aria-label="Main">
          {MAIN.map(link)}
          <div className="rail-gap" />
          {MORE.map(link)}
        </nav>
        <AccountMenu />
      </aside>

      <main id="main" className="shell-main" tabIndex={-1}>{children}</main>

      <nav className="tabbar" aria-label="Main">
        {MAIN.map(({ href, label, short, Icon }) => (
          <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.5} aria-hidden /> {short ?? label}
          </Link>
        ))}
        <Sheet>
          <SheetTrigger aria-current={MORE.some((m) => on(m.href)) ? "page" : undefined}>
            <Menu size={20} strokeWidth={1.5} aria-hidden /> More
          </SheetTrigger>
          <SheetContent side="bottom" className="more" aria-describedby={undefined}>
            <SheetTitle className="more-title">More</SheetTitle>
            {MORE.map((m) => (
              <SheetClose asChild key={m.href}>{link(m)}</SheetClose>
            ))}
            <AccountMenu />
          </SheetContent>
        </Sheet>
      </nav>

      <CommandPalette />
    </div>
  );
}
