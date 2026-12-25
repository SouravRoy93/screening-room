// One search for the whole app. Opens with Ctrl/⌘ K, "/" or the search button.
// Enter opens a result; Shift+Enter, or the button on the row, puts it straight
// into today. Tables and places are searched here; films also ask TMDB.
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Bell, CalendarDays, CalendarPlus, Moon, Pencil, Users } from "lucide-react";
import { Command as Cmdk } from "cmdk";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { KindIcon } from "@/components/kind";
import { useAddToDay } from "@/hooks/use-add-to-day";
import type { NewDayItem } from "@/lib/day";
import { IMG_BASE, IMG_POSTER, type DiningItem, type MediaItem, type PlaceItem } from "@/types";

const API_BASE = import.meta.env.VITE_API_URL || "";
const BASE = import.meta.env.BASE_URL;
const OPEN = "sr:search";

export const openPalette = () => window.dispatchEvent(new Event(OPEN));

type Hit = NewDayItem & { href: string; poster?: string | null };

export const filmPlan = (f: Pick<MediaItem, "media_type" | "tmdb_id" | "title" | "year"> & { poster_path?: string | null }, dur?: number | null): Hit => ({
  kind: "film", title: f.title, sub: [f.media_type === "tv" ? "Series" : "Film", f.year].filter(Boolean).join(", "),
  href: `/films/${f.media_type}/${f.tmdb_id}`, dur: dur || (f.media_type === "tv" ? 60 : 120),
  ...(f.poster_path ? { img: `${IMG_BASE}${f.poster_path}` } : {}),
});
export const tablePlan = (d: DiningItem): Hit => ({
  kind: "table", title: d.name, sub: [d.cuisine, d.neighborhood || d.city].filter(Boolean).join(", "), href: `/dining/${d.id}`, dur: 120,
});
export const placePlan = (p: PlaceItem): Hit => ({
  kind: "place", title: p.name, sub: [p.area, p.city].filter(Boolean).join(", "), href: `/places/${p.id}`, dur: p.dur || 90,
  ...(p.img ? { img: p.img } : {}),
});

const PAGES = [
  { label: "Today", href: "/", Icon: CalendarDays },
  { label: "Write your own plan", href: "/?own=1", Icon: Pencil },
  { label: "Plan an evening", href: "/evening", Icon: Moon },
  { label: "Table Watch", href: "/watch", Icon: Bell },
  { label: "Social", href: "/social", Icon: Users },
];

const load = <T,>(file: string): Promise<T[]> =>
  fetch(`${BASE}${file}`).then((r) => (r.ok ? r.json() : [])).then((d) => (Array.isArray(d) ? d : [])).catch(() => []);

/** Name matches first, and among those the ones that start with the query. */
function rank<T>(items: T[], q: string, name: (t: T) => string, rest: (t: T) => string): T[] {
  const scored: [number, T][] = [];
  for (const it of items) {
    const n = name(it).toLowerCase().replace(/^the /, "");
    if (n === q) { scored.push([-1, it]); continue; }
    const s = n.startsWith(q) ? 0 : n.includes(` ${q}`) ? 1 : n.includes(q) ? 2 : rest(it).toLowerCase().includes(q) ? 3 : -1;
    if (s >= 0) scored.push([s, it]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, 5).map((x) => x[1]);
}

export function CommandPalette() {
  const [, nav] = useLocation();
  const add = useAddToDay();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [value, setValue] = useState("");
  const [dining, setDining] = useState<DiningItem[]>([]);
  const [places, setPlaces] = useState<PlaceItem[]>([]);
  const [films, setFilms] = useState<MediaItem[]>([]);
  const [live, setLive] = useState<MediaItem[]>([]);
  const [searching, setSearching] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el?.closest("input, textarea, select, [contenteditable]");
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener(OPEN, show);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(OPEN, show); window.removeEventListener("keydown", onKey); };
  }, []);

  // Catalogs load the first time search opens, not with the page.
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    void load<DiningItem>("dining.json").then(setDining);
    void load<PlaceItem>("places.json").then(setPlaces);
    void load<MediaItem>("catalog-top.json").then(setFilms);
  }, [open]);

  const query = q.trim().toLowerCase();

  useEffect(() => {
    setLive([]);
    if (!open || query.length < 2) { setSearching(false); return; }
    const ctl = new AbortController();
    setSearching(true);
    const t = setTimeout(() => {
      fetch(`${API_BASE}/tmdb/search?query=${encodeURIComponent(query)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((d) => { setLive(Array.isArray(d) ? d : []); setSearching(false); })
        .catch(() => { if (!ctl.signal.aborted) setSearching(false); });
    }, 300);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [open, query]);

  const groups = useMemo(() => {
    if (query.length < 2) return [];
    const seen = new Set<string>();
    const media = [...rank(films, query, (f) => f.title, () => ""), ...live].filter((f) => {
      const k = `${f.media_type}:${f.tmdb_id}`;
      return seen.has(k) ? false : (seen.add(k), true);
    }).slice(0, 6);
    return [
      { name: "Dining", hits: rank(dining, query, (d) => d.name, (d) => `${d.cuisine} ${d.neighborhood} ${d.city}`).map(tablePlan) },
      { name: "Places", hits: rank(places, query, (p) => p.name, (p) => `${p.area} ${p.city} ${(p.styles || []).join(" ")}`).map(placePlan) },
      { name: "Films and TV", hits: media.map((f) => ({ ...filmPlan(f), poster: f.poster_path })) },
    ].filter((g) => g.hits.length);
  }, [query, films, live, dining, places]);

  const hits = useMemo(() => new Map(groups.flatMap((g) => g.hits).map((h) => [h.href, h])), [groups]);
  const pages = PAGES.filter((p) => !query || p.label.toLowerCase().includes(query));

  const close = () => { setOpen(false); setQ(""); };
  const go = (href: string) => { close(); nav(href); };
  const plan = ({ poster: _poster, ...hit }: Hit) => { close(); add(hit); };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent className="pal" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Search</DialogTitle>
        <Cmdk
          shouldFilter={false} value={value} onValueChange={setValue} label="Search"
          onKeyDown={(e) => {
            const hit = hits.get(value);
            if (e.key === "Enter" && e.shiftKey && hit) { e.preventDefault(); plan(hit); }
          }}
        >
          <Cmdk.Input className="pal-input" value={q} onValueChange={setQ} placeholder="Films, tables, places" />
          <Cmdk.List className="pal-list">
            {groups.map((g) => (
              <Cmdk.Group key={g.name} heading={g.name}>
                {g.hits.map((h) => (
                  <Cmdk.Item key={h.href} value={h.href} onSelect={() => go(h.href)} className="pal-item">
                    {"poster" in h && h.poster
                      ? <img src={`${IMG_POSTER}${h.poster}`} alt="" className="pal-poster" />
                      : <span className="pal-icon"><KindIcon kind={h.kind} /></span>}
                    <span className="pal-text"><span>{h.title}</span><small>{h.sub}</small></span>
                    <button
                      type="button" className="pal-add" tabIndex={-1} aria-label={`Add ${h.title} to today`}
                      onClick={(e) => { e.stopPropagation(); plan(h); }}
                    >
                      <CalendarPlus size={16} strokeWidth={1.5} aria-hidden />
                    </button>
                  </Cmdk.Item>
                ))}
              </Cmdk.Group>
            ))}
            {pages.length > 0 && (
              <Cmdk.Group heading="Go to">
                {pages.map(({ label, href, Icon }) => (
                  <Cmdk.Item key={href} value={`page:${href}`} onSelect={() => go(href)} className="pal-item">
                    <span className="pal-icon"><Icon size={16} strokeWidth={1.5} aria-hidden /></span>
                    <span className="pal-text"><span>{label}</span></span>
                  </Cmdk.Item>
                ))}
              </Cmdk.Group>
            )}
            {query.length >= 2 && !groups.length && !pages.length && (
              <div className="pal-empty" role="status">{searching ? "Searching" : `Nothing found for “${q.trim()}”`}</div>
            )}
          </Cmdk.List>
          <div className="pal-foot" aria-hidden>
            <span><kbd>Enter</kbd> open</span>
            <span><kbd>Shift</kbd> <kbd>Enter</kbd> add to today</span>
          </div>
        </Cmdk>
      </DialogContent>
    </Dialog>
  );
}
