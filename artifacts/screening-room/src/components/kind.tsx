// One icon and one quiet hue per kind of thing, used everywhere a film, a
// table and a place sit side by side.
import { Clapperboard, Landmark, Pencil, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { DayKind } from "@/lib/day";

const ICON: Record<DayKind, LucideIcon> = { film: Clapperboard, table: UtensilsCrossed, place: Landmark, own: Pencil };

export function KindIcon({ kind, size = 16 }: { kind: DayKind; size?: number }) {
  const I = ICON[kind];
  return <I size={size} strokeWidth={1.5} className={`k-${kind}`} aria-hidden />;
}

