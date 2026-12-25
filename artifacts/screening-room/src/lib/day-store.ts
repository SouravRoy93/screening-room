// Where day plans live. This browser's localStorage answers first, so the page
// is instant and works offline; the day_items table carries plans between
// devices (scripts/sql/day_items.sql). Every change is saved here, marked
// pending, then sent. See mergeBook in lib/day.ts for who wins.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { mergeBook, parseBook, type DayItem, type DayRow } from "@/lib/day";

type Book = Record<string, DayItem[]>;

const keyFor = (userId: string) => `sr_day_${userId}`;
const pendingKeyFor = (userId: string) => `sr_day_pending_${userId}`;
const cache = new Map<string, Book>();
const listeners = new Set<() => void>();
const NONE: DayItem[] = [];

function read(userId: string): Book {
  let b = cache.get(userId);
  if (!b) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(keyFor(userId)); } catch { /* private mode */ }
    b = parseBook(raw);
    cache.set(userId, b);
  }
  return b;
}

function store(userId: string, next: Book) {
  cache.set(userId, next);
  try { localStorage.setItem(keyFor(userId), JSON.stringify(next)); } catch { /* private mode: keep it in memory */ }
  listeners.forEach((l) => l());
}

function write(userId: string, day: string, items: DayItem[], changed: string) {
  setPending(userId, { ...readPending(userId), [changed]: crypto.randomUUID() });
  const next = { ...read(userId) };
  if (items.length) next[day] = items; else delete next[day];
  store(userId, next);
  syncSoon(userId);
}

// ── Pending: item id → a token for its latest unsent change ──────────────────
type Pending = Record<string, string>;
const pendingCache = new Map<string, Pending>();

function readPending(userId: string): Pending {
  let p = pendingCache.get(userId);
  if (!p) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(pendingKeyFor(userId)); } catch { /* private mode */ }
    try { p = raw ? (JSON.parse(raw) as Pending) : undefined; } catch { /* treat as never synced */ }
    // Never synced here: plans made before syncing existed all need sending.
    p ??= Object.fromEntries(Object.values(read(userId)).flat().map((i) => [i.id, "first"]));
    pendingCache.set(userId, p);
  }
  return p;
}

function setPending(userId: string, p: Pending) {
  pendingCache.set(userId, p);
  try { localStorage.setItem(pendingKeyFor(userId), JSON.stringify(p)); } catch { /* private mode */ }
}

// ── Sync ─────────────────────────────────────────────────────────────────────
const PAGE = 1000; // the most rows Supabase returns at once

async function push(userId: string) {
  const sent = { ...readPending(userId) };
  const ids = Object.keys(sent);
  if (!ids.length) return;
  const rows = Object.entries(read(userId)).flatMap(([day, items]) =>
    items.filter((i) => i.id in sent).map((item) => ({ user_id: userId, id: item.id, day, item })));
  const kept = new Set(rows.map((r) => r.id));
  const gone = ids.filter((id) => !kept.has(id));
  if (rows.length) {
    const { error } = await supabase.from("day_items").upsert(rows, { onConflict: "user_id,id" });
    if (error) throw error;
  }
  for (let i = 0; i < gone.length; i += 100) {
    const { error } = await supabase.from("day_items").delete().eq("user_id", userId).in("id", gone.slice(i, i + 100));
    if (error) throw error;
  }
  // Anything changed again while this was in flight has a new token and stays.
  setPending(userId, Object.fromEntries(Object.entries(readPending(userId)).filter(([id, t]) => sent[id] !== t)));
}

async function pull(userId: string) {
  const rows: DayRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("day_items").select("id, day, item")
      .eq("user_id", userId).order("id").range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data as DayRow[]));
    if (data.length < PAGE) break;
  }
  store(userId, mergeBook(read(userId), rows, new Set(Object.keys(readPending(userId)))));
}

async function sync(userId: string) {
  // Without a session the answer would be about nobody's plans.
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== userId) return;
  try {
    await push(userId);
    await pull(userId);
    setSynced(true);
  } catch (e) {
    // The plan is safe on this device and still pending; the next sync retries.
    console.warn("Day plans didn't sync", e);
    setSynced(false);
  }
}

let queue: Promise<unknown> = Promise.resolve();
/** One sync at a time, across tabs too where the browser can lock. */
function syncNow(userId: string) {
  queue = queue.then(async () => {
    if (navigator.locks) await navigator.locks.request("sr_day_sync", () => sync(userId));
    else await sync(userId);
  }).catch(() => {});
}

let timer: ReturnType<typeof setTimeout> | undefined;
function syncSoon(userId: string) {
  clearTimeout(timer);
  timer = setTimeout(() => syncNow(userId), 500);
}

let synced: boolean | null = null;
function setSynced(v: boolean) {
  synced = v;
  listeners.forEach((l) => l());
}

/** Whether the last sync worked. Null until the first one finishes. */
export function useDaySynced(): boolean | null {
  return useSyncExternalStore(subscribe, () => synced);
}

/** Keep this device in step: on opening, on coming back to it, on reconnecting. */
export function useDaySync(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;
    const go = () => syncNow(userId);
    const seen = () => { if (document.visibilityState === "visible") go(); };
    go();
    window.addEventListener("online", go);
    window.addEventListener("focus", go);
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.removeEventListener("online", go);
      window.removeEventListener("focus", go);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [userId]);
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith("sr_day_")) { cache.clear(); pendingCache.clear(); cb(); }
  };
  listeners.add(cb);
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}

export function getDay(userId: string, day: string): DayItem[] {
  return read(userId)[day] ?? NONE;
}

/** The last thing added on this device, so the page can print its ticket. */
export const lastAdded = { id: "" };

export function addItem(userId: string, day: string, item: Omit<DayItem, "id">): DayItem {
  const full: DayItem = { ...item, id: crypto.randomUUID() };
  lastAdded.id = full.id;
  write(userId, day, [...getDay(userId, day), full], full.id);
  return full;
}

export function updateItem(userId: string, day: string, id: string, patch: Partial<DayItem>) {
  write(userId, day, getDay(userId, day).map((i) => (i.id === id ? { ...i, ...patch } : i)), id);
}

export function removeItem(userId: string, day: string, id: string) {
  write(userId, day, getDay(userId, day).filter((i) => i.id !== id), id);
}

/** Put an item back exactly as it was: the undo for a removal. */
export function restoreItem(userId: string, day: string, item: DayItem) {
  write(userId, day, [...getDay(userId, day).filter((i) => i.id !== item.id), item], item.id);
}

export function forgetDays(userId: string) {
  cache.delete(userId);
  pendingCache.delete(userId);
  try { localStorage.removeItem(keyFor(userId)); localStorage.removeItem(pendingKeyFor(userId)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useDayBook(userId: string | undefined): Book {
  const snap = useCallback(() => (userId ? read(userId) : EMPTY), [userId]);
  return useSyncExternalStore(subscribe, snap);
}
const EMPTY: Book = {};
