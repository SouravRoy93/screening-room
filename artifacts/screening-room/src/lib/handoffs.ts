// ─────────────────────────────────────────────────────────────────────────────
// From intent to action (Obsession roadmap #10). "Want to go" used to lead
// nowhere — these are the handoffs that make plans real: booking deep links,
// maps, streaming/showtimes, and a calendar invite that carries the app's
// concierge notes (dress, arrival, best tables) into your evening.
// Pure string builders — testable, no browser APIs except downloadIcs.
// ─────────────────────────────────────────────────────────────────────────────

// ── Deep links ───────────────────────────────────────────────────────────────

export function resyUrl(name: string): string {
  return `https://resy.com/search?query=${encodeURIComponent(name)}`;
}

export function openTableUrl(name: string, city?: string | null): string {
  const term = city ? `${name} ${city}` : name;
  return `https://www.opentable.com/s?term=${encodeURIComponent(term)}`;
}

export function mapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function justWatchUrl(title: string): string {
  return `https://www.justwatch.com/us/search?q=${encodeURIComponent(title)}`;
}

export function showtimesUrl(title: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`${title} showtimes near me`)}`;
}

// ── Calendar (.ics) ──────────────────────────────────────────────────────────

export interface CalendarEvent {
  title: string;
  start: Date;
  durationMin: number;
  description?: string;
  location?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

function icsDate(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
}

/** RFC 5545 text escaping: backslash, semicolon, comma, newlines. */
function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function eventLines(ev: CalendarEvent, uid: string, stamp: Date): string[] {
  const end = new Date(ev.start.getTime() + ev.durationMin * 60_000);
  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${icsDate(stamp)}`,
    `DTSTART:${icsDate(ev.start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${esc(ev.title)}`,
    ...(ev.location ? [`LOCATION:${esc(ev.location)}`] : []),
    ...(ev.description ? [`DESCRIPTION:${esc(ev.description)}`] : []),
    "END:VEVENT",
  ];
}

/** One file, one or many events. */
export function buildIcsMany(evs: { ev: CalendarEvent; uid: string }[], stamp: Date): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Screening Room//EN",
    "CALSCALE:GREGORIAN",
    ...evs.flatMap(({ ev, uid }) => eventLines(ev, uid, stamp)),
    "END:VCALENDAR",
  ].join("\r\n") + "\r\n";
}

/** Deterministic given (event, uid, stamp) — see handoffs.selftest.ts. */
export function buildIcs(ev: CalendarEvent, uid: string, stamp: Date): string {
  return buildIcsMany([{ ev, uid }], stamp);
}

const icsUid = (ev: CalendarEvent) =>
  `${ev.start.getTime()}-${ev.title.replace(/\W+/g, "").slice(0, 24)}@screening-room`;

function saveIcs(text: string, name: string): void {
  const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/\W+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() + ".ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

/** Browser-only: build the invite and hand it to the user as a download. */
export function downloadIcs(ev: CalendarEvent): void {
  saveIcs(buildIcs(ev, icsUid(ev), new Date()), ev.title);
}

/** Browser-only: a whole day as one calendar file. */
export function downloadDayIcs(evs: CalendarEvent[], name: string): void {
  saveIcs(buildIcsMany(evs.map((ev) => ({ ev, uid: icsUid(ev) })), new Date()), name);
}

// ── Time helpers ─────────────────────────────────────────────────────────────

/**
 * The coming Saturday at hh:mm local — a civilised default for making plans.
 * If it's already Saturday and the hour hasn't passed, that means tonight.
 */
export function nextSaturday(hour: number, minute = 0, from = new Date()): Date {
  const d = new Date(from);
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= from.getTime()) d.setDate(d.getDate() + 7);
  return d;
}

/** Format for an <input type="datetime-local"> value. */
export function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
