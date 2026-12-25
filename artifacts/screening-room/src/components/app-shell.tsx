// The frame around every signed-in page: one dock, with Add in the middle, and
// one search that reaches everything from anywhere.
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Bell, Menu, Moon, Plus, Users, type LucideIcon } from "lucide-react";
import "./shell.css";
import { AccountMenu } from "@/components/account-menu";
import { Icon } from "@/components/kind";
import { CommandPalette, openPalette } from "@/components/command-palette";
import { useAuth } from "@/hooks/use-auth";
import { useDaySync } from "@/lib/day-store";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const MAIN = [
  { href: "/", label: "Today", icon: "today" },
  { href: "/films", label: "Films", icon: "film" },
  { href: "/dining", label: "Dining", icon: "table" },
  { href: "/places", label: "Places", icon: "place" },
] as const;
const MORE: { href: string; label: string; Icon: LucideIcon }[] = [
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

export function AppShell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const { user } = useAuth();
  useDaySync(user?.id);
  const on = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

  const tab = ({ href, label, icon }: (typeof MAIN)[number]) => (
    <Link key={href} href={href} className={`dock-tab dock-${icon}`} aria-current={on(href) ? "page" : undefined}>
      <Icon name={icon} /> {label}
    </Link>
  );
  const section = MAIN.find((m) => m.href !== "/" && on(m.href))?.icon;

  return (
    <div className="shell" data-section={section}>
      <a className="skip" href="#main">Skip to content</a>

      <main id="main" className="shell-main" tabIndex={-1}>{children}</main>

      <nav className="dock" aria-label="Main">
        {MAIN.slice(0, 2).map(tab)}
        <button className="dock-tab dock-add" onClick={openPalette}><Plus size={24} strokeWidth={3} aria-hidden /> Add</button>
        {MAIN.slice(2).map(tab)}
        <Sheet>
          <SheetTrigger className="dock-tab" aria-current={MORE.some((m) => on(m.href)) ? "page" : undefined}>
            <Menu size={24} strokeWidth={2} aria-hidden /> More
          </SheetTrigger>
          <SheetContent side="bottom" className="more" aria-describedby={undefined}>
            <SheetTitle className="more-title">More</SheetTitle>
            {MORE.map(({ href, label, Icon: I }) => (
              <SheetClose asChild key={href}>
                <Link href={href} className="more-link" aria-current={on(href) ? "page" : undefined}><I size={20} strokeWidth={2} aria-hidden /> {label}</Link>
              </SheetClose>
            ))}
            <AccountMenu />
          </SheetContent>
        </Sheet>
      </nav>

      <CommandPalette />
    </div>
  );
}
