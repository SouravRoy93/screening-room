// ─────────────────────────────────────────────────────────────────────────────
// The sky over the day plan: what colour it is at a given minute, and how a
// position in the row of tickets maps to a time. Pure; see sky.selftest.ts.
// ─────────────────────────────────────────────────────────────────────────────
import type { DayItem } from "@/lib/day";

type Rgb = [number, number, number];
type Stop = [hour: number, top: string, mid: string, low: string, ground: string];

// Day and night meet in two near-instant flips (6:30 and 16:30) that CSS turns
// into a short fade, so text never sits on a half-and-half colour.
const DAWN = 6.5, DUSK = 16.5;
const STOPS: Stop[] = [
  [4, "#080a30", "#171560", "#35278a", "#07082a"],
  [DAWN, "#33207e", "#8a2b8f", "#f0766a", "#22094a"],
  [DAWN + 0.01, "#8fb2ff", "#ffc2c9", "#ffd9a0", "#33247a"],
  [9, "#6cc1ff", "#a5dcff", "#e6f6ff", "#153a9c"],
  [13, "#38a5ff", "#7cc8ff", "#cdebff", "#0f36a0"],
  [DUSK, "#62aeff", "#ffd694", "#ffb45e", "#4a2488"],
  [DUSK + 0.01, "#4a2a9c", "#c4347a", "#ff8a3d", "#3d1160"],
  [19, "#27146b", "#8a2b8f", "#f0566a", "#22094a"],
  [21, "#10104a", "#2c2080", "#7a3bb0", "#0d0b3a"],
  [24, "#080a30", "#171560", "#35278a", "#07082a"],
  [28, "#080a30", "#171560", "#35278a", "#07082a"],
];

const parse = (c: string): Rgb => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as Rgb;
export function mix(a: string, b: string, t: number): string {
  const x = parse(a), y = parse(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(" ")})`;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Custom properties for the sky at `min`, in minutes from the day's midnight. */
export function skyAt(min: number): Record<"--sky-a" | "--sky-b" | "--sky-c" | "--ground" | "--night" | "--sky-ink" | "--orb", string> {
  const h = clamp(min / 60, 4, 28);
  const i = Math.max(1, STOPS.findIndex((s) => s[0] >= h));
  const a = STOPS[i - 1], b = STOPS[i], t = (h - a[0]) / (b[0] - a[0]);
  const night = h < 12 ? clamp((DAWN - h) / 1.5, 0, 1) : clamp((h - 17.4) / 2, 0, 1);
  return {
    "--sky-a": mix(a[1], b[1], t), "--sky-b": mix(a[2], b[2], t), "--sky-c": mix(a[3], b[3], t), "--ground": mix(a[4], b[4], t),
    "--night": String(night),
    "--sky-ink": h > DAWN && h <= DUSK ? "#15104a" : "#ffffff",
    "--orb": mix("#fff04a", "#f1edff", night),
  };
}

type Timed = Pick<DayItem, "start">;

/** Between two tickets it is between their two times. */
export function minuteAt(items: Timed[], pos: number): number {
  const i = clamp(Math.floor(pos), 0, items.length - 1), j = Math.min(i + 1, items.length - 1);
  return items[i].start + (items[j].start - items[i].start) * clamp(pos - i, 0, 1);
}

export function positionAt(items: Timed[], min: number): number {
  for (let i = 0; i < items.length; i++) {
    if (min > items[i].start) continue;
    if (!i) return 0;
    const from = items[i - 1].start;
    return i - 1 + (min - from) / (items[i].start - from);
  }
  return Math.max(0, items.length - 1);
}

/** The ticket to show first: the next thing not done, or the last one. */
export function nextUp(items: DayItem[], now: number | null): number {
  const i = items.findIndex((x) => !x.done && (now === null || x.start + x.dur > now));
  return i < 0 ? Math.max(0, items.length - 1) : i;
}
