// One icon and one colour per kind of thing, used everywhere a film, a table
// and a place sit side by side. Parts of each icon move the way the real thing
// does when the button around it is hovered (see .ic in shell.css).
import type { ReactNode } from "react";
import type { DayKind } from "@/lib/day";

const ART = {
  today: <><circle className="fl" cx="12" cy="12" r="4.6" /><g className="ic-spin"><path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M5.1 18.9l1.7-1.7M17.2 6.8l1.7-1.7" /></g></>,
  film: <><rect className="fl" x="3" y="10" width="18" height="11" rx="2.4" /><g className="ic-clap"><path className="fl" d="M3.2 9.6 2.6 6.4l16.8-3.6.6 3.2z" /><path d="m7.6 5.4 2 2.8M13 4.2l2 2.8" /></g></>,
  table: <><g className="ic-lift"><path className="fl" d="M3.6 16a8.4 8.4 0 0 1 16.8 0z" /><circle cx="12" cy="5.8" r="1.5" /></g><path d="M2 19.4h20" /></>,
  place: <><ellipse className="ic-shadow" cx="12" cy="21" rx="4" ry="1" /><g className="ic-hop"><path className="fl" d="M12 19.4s6.8-5.6 6.8-10.6a6.8 6.8 0 0 0-13.6 0c0 5 6.8 10.6 6.8 10.6z" /><circle cx="12" cy="8.8" r="2.3" /></g></>,
  own: <g className="ic-beat"><path className="fl" d="M12 20.4S3.4 15.3 3.4 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.6 2.6c0 6.1-8.6 11.2-8.6 11.2z" /></g>,
  star: <g className="ic-twirl"><path className="fl" d="m12 2.8 2.7 5.9 6.4.7-4.8 4.3 1.4 6.3-5.7-3.3L6.3 20l1.4-6.3L2.9 9.4l6.4-.7z" /></g>,
} satisfies Record<DayKind | "today" | "star", ReactNode>;

export function Icon({ name, size = 24, className = "" }: { name: keyof typeof ART; size?: number; className?: string }) {
  return <svg className={`ic ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{ART[name]}</svg>;
}

export function KindIcon({ kind, size = 20 }: { kind: DayKind; size?: number }) {
  return <Icon name={kind} size={size} className={`k-${kind}`} />;
}
