// ─────────────────────────────────────────────────────────────────────────────
// The day plan. Pure functions over a small list of items: where the day
// starts and ends, where a new item should go, what overlaps. No storage and
// no DOM here; see lib/day-store.ts and day.selftest.ts.
//
// A day runs 4am to 4am, so a film at half past midnight still belongs to the
// evening it was planned for. Times are minutes from that day's midnight, which
// means 00:30 is stored as 1470.
// ─────────────────────────────────────────────────────────────────────────────

export type DayKind = "film" | "table" | "place" | "own";

export interface DayItem {
  id: string;
  kind: DayKind;
  title: string;
  sub?: string;
  /** In-app link, e.g. /dining/1001. Absent for the member's own entries. */
  href?: string;
  start: number;
  dur: number;
  done?: boolean;
}

export type NewDayItem = Omit<DayItem, "id" | "start"> & { start?: number };

export const DAY_BREAK = 4 * 60;
export const DAY_LAST = DAY_BREAK + 24 * 60 - 15;
export const SNAP = 15;

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function shiftKey(key: string, days: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

/** Which plan "now" belongs to: before 4am it is still last night. */
export function todayKey(now: Date): string {
  const d = new Date(now);
  if (d.getHours() * 60 + d.getMinutes() < DAY_BREAK) d.setDate(d.getDate() - 1);
  return dateKey(d);
}

export function nowMinutes(now: Date): number {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < DAY_BREAK ? m + 1440 : m;
}

/** "00:30" → 1470, "19:30" → 1170. Null when it isn't a time. */
export function parseTime(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  if (Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return v < DAY_BREAK ? v + 1440 : v;
}

/** 1470 → "00:30", for a time input. */
export function timeValue(min: number): string {
  const v = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`;
}

/** 1170 → "7:30 PM" */
export function clock(min: number): string {
  const v = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(v / 60);
  return `${h % 12 || 12}:${pad(v % 60)} ${h < 12 ? "AM" : "PM"}`;
}

/** 90 → "1 h 30 min" */
export function span(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 min";
}

export function clampStart(min: number): number {
  const snapped = Math.round(min / SNAP) * SNAP;
  return Math.max(DAY_BREAK, Math.min(DAY_LAST, snapped));
}

export function sortDay(items: DayItem[]): DayItem[] {
  return [...items].sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
}

export function overlaps(a: Pick<DayItem, "start" | "dur">, b: Pick<DayItem, "start" | "dur">): boolean {
  return a.start < b.start + b.dur && b.start < a.start + a.dur;
}

/** The hour each kind usually belongs at, before looking at what's planned. */
const USUAL: Record<DayKind, number> = { place: 10 * 60, table: 19 * 60 + 30, film: 21 * 60, own: 9 * 60 };

/**
 * A sensible start for something new: its usual hour, never in the past, and
 * pushed along until it fits. When nothing later fits it keeps the first
 * choice, and the page says what it overlaps.
 */
export function suggestStart(items: DayItem[], kind: DayKind, dur: number, now: number | null): number {
  const floor = now === null ? DAY_BREAK : Math.ceil((now + 5) / 30) * 30;
  const first = clampStart(Math.max(USUAL[kind], floor));
  let at = first;
  for (const it of sortDay(items)) {
    if (overlaps({ start: at, dur }, it)) at = Math.ceil((it.start + it.dur) / SNAP) * SNAP;
  }
  return at + dur <= DAY_BREAK + 1440 ? at : first;
}

/** Side-by-side lanes for items that overlap, for the day strip. */
export function lanes(items: DayItem[]): { lane: Record<string, number>; count: number } {
  const ends: number[] = [];
  const lane: Record<string, number> = {};
  for (const it of sortDay(items)) {
    let i = ends.findIndex((e) => e <= it.start);
    if (i < 0) i = ends.length;
    ends[i] = it.start + it.dur;
    lane[it.id] = i;
  }
  return { lane, count: Math.max(1, ends.length) };
}

/** The hours the strip shows: 8am to 1am, wider when something sits outside. */
export function dayWindow(items: DayItem[], now: number | null): [number, number] {
  let a = 8 * 60, b = 25 * 60;
  for (const it of items) { a = Math.min(a, it.start); b = Math.max(b, it.start + it.dur); }
  if (now !== null) { a = Math.min(a, now); b = Math.max(b, now); }
  return [Math.max(DAY_BREAK, Math.floor(a / 60) * 60), Math.min(DAY_BREAK + 1440, Math.ceil(b / 60) * 60)];
}

/** A plan item as the day_items table holds it. */
export interface DayRow { id: string; day: string; item: DayItem }

/**
 * Bring a device up to date with the server. The server's list wins, so what
 * another device changed or removed shows up here, except for items changed on
 * this device and not sent yet (`pending`), which stay exactly as they are.
 */
export function mergeBook(book: Record<string, DayItem[]>, rows: DayRow[], pending: Set<string>): Record<string, DayItem[]> {
  const merged: Record<string, DayItem[]> = {};
  const put = (day: string, item: DayItem) => { (merged[day] ??= []).push(item); };
  for (const [day, items] of Object.entries(book)) for (const i of items) if (pending.has(i.id)) put(day, i);
  for (const r of rows) if (!pending.has(r.id)) put(r.day, { ...r.item, id: r.id });
  return parseBook(JSON.stringify(merged));
}

/** Read stored plans defensively: anything malformed is dropped, not fatal. */
export function parseBook(raw: string | null): Record<string, DayItem[]> {
  if (!raw) return {};
  try {
    const book = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, DayItem[]> = {};
    for (const [key, list] of Object.entries(book || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(list)) continue;
      const items = list.filter((i): i is DayItem =>
        !!i && typeof i.id === "string" && typeof i.title === "string" &&
        Number.isFinite(i.start) && Number.isFinite(i.dur) && i.kind in USUAL);
      if (items.length) out[key] = items;
    }
    return out;
  } catch { return {}; }
}
