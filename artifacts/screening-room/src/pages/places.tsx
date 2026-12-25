import { useState, useMemo, useEffect, useRef, useCallback, Fragment } from "react";
import { Link } from "wouter";
import { Bookmark, CalendarPlus, Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHead } from "@/components/page-head";
import { KindIcon } from "@/components/kind";
import { useAddToDay } from "@/hooks/use-add-to-day";
import { nowMinutes, shiftKey, todayKey } from "@/lib/day";
import { usePlaces } from "@/hooks/use-catalog";
import { useAuth } from "@/hooks/use-auth";
import { pushSave, hydratePlaces, migratePlacesLocal } from "@/lib/cloud-saves";
import { choosePlace } from "@/lib/choose";
import { ChooseForMe } from "@/components/choose-for-me";
import type { PlaceItem } from "@/types";

const API_BASE = import.meta.env.VITE_API_URL || "";

const _photoMemo = new Map<string, string | null>();
function useLivePhoto(p: { img?: string | null; photoName?: string | null; placeId?: string | null; name?: string | null }) {
  const [url, setUrl] = useState<string | null>(p.img || null);
  useEffect(() => {
    let alive = true;
    const key = p.placeId || p.photoName || p.name || p.img || "";

    // Resolve a fresh photo from the API. Try the stored Google token / placeId
    // first (tokens expire, placeId is stable); then, for legacy curated places
    // that have neither, fall back to a live search by name.
    const goLive = async () => {
      if (key && _photoMemo.has(key)) { if (alive) setUrl(_photoMemo.get(key)!); return; }
      try {
        const qs = [
          p.photoName ? `name=${encodeURIComponent(p.photoName)}` : "",
          p.placeId ? `placeId=${encodeURIComponent(p.placeId)}` : "",
        ].filter(Boolean).join("&");
        if (qs) {
          const r = await fetch(`${API_BASE}/places/photo?${qs}&w=640`);
          const d = r.ok ? await r.json() : null;
          const u = (d && d.photo_url) || null;
          if (u) { if (key) _photoMemo.set(key, u); if (alive) setUrl(u); return; }
        }
        if (p.name) {
          const r = await fetch(`${API_BASE}/places/explore?q=${encodeURIComponent(p.name)}`);
          const d = r.ok ? await r.json() : null;
          const u = Array.isArray(d) && d[0] && d[0].photo_url ? d[0].photo_url : null;
          if (u) { if (key) _photoMemo.set(key, u); if (alive) setUrl(u); return; }
        }
        if (alive) setUrl(null);
      } catch { if (alive) setUrl(null); }
    };

    if (p.img) {
      // Show the stored image, but verify it actually loads — many legacy
      // Wikimedia URLs have rotted. If it 404s, self-heal with a live photo.
      setUrl(p.img);
      const probe = new Image();
      probe.onerror = () => { if (alive) goLive(); };
      probe.src = p.img;
      return () => { alive = false; };
    }

    goLive();
    return () => { alive = false; };
  }, [p.img, p.photoName, p.placeId, p.name]);
  return url;
}

interface LivePlace {
  place_id: string;
  name: string;
  rating: number | null;
  user_rating_count: number | null;
  address: string;
  short_address: string;
  photo_url: string | null;
  types: string[];
}

const STYLES = ["Iconic","Hidden gems","Luxury","Romantic","Food & cafés","Culture","Nature & views","Nightlife","Shopping","Wellness","Photography","Family"];
const MOODS: [string, string][] = [
  ["all","All"],["beautiful","Beautiful"],["romantic","Romantic"],
  ["calm","Calm"],["premium","Premium"],["hidden","Hidden gems"],
  ["iconic","Iconic"],["photo","Good for photos"],["quick","Under 90 minutes"],
  ["avoid-crowds","Uncrowded"],["classy","Classy"],
];
const WX: Record<number, string> = {
  0:"clear",1:"mostly clear",2:"partly cloudy",3:"overcast",45:"foggy",48:"foggy",
  51:"light drizzle",61:"light rain",63:"rain",71:"snow",80:"showers",95:"thunderstorms",
};

function getLS<T>(k: string, def: T): T {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; }
}
function setLS(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

function TasteForm({ initial, onSave, onSkip }: { initial: string[]; onSave: (styles: string[]) => void; onSkip: () => void }) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initial));
  return (
    <section className="taste pl-taste" aria-labelledby="pl-taste-h">
      <h2 id="pl-taste-h" className="h2">How do you like to explore?</h2>
      <p className="quiet">Pick a few and places like that come up first.</p>
      <div className="chips">
        {STYLES.map(s => (
          <button
            key={s} className="chip" aria-pressed={picked.has(s)}
            onClick={() => setPicked(prev => { const n = new Set(prev); if (n.has(s)) n.delete(s); else n.add(s); return n; })}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="taste-foot">
        <button className="btn btn-primary" disabled={picked.size === 0} onClick={() => onSave([...picked])}>Save</button>
        <button className="btn" onClick={onSkip}>{initial.length ? "Cancel" : "Skip"}</button>
      </div>
    </section>
  );
}

function LeafletMap({ places }: { places: PlaceItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const pinsRef = useRef<any>(null);

  useEffect(() => {
    const L = (window as any).L;
    if (!L || !ref.current) return;
    if (!mapRef.current) {
      mapRef.current = L.map(ref.current, { center: [40.7128, -74.006], zoom: 12, scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(mapRef.current);
      pinsRef.current = L.layerGroup().addTo(mapRef.current);
      setTimeout(() => mapRef.current?.invalidateSize(), 80);
    }
    const css = getComputedStyle(document.documentElement);
    const pin = { radius: 7, color: css.getPropertyValue("--bg").trim(), weight: 2, fillColor: css.getPropertyValue("--lamp").trim(), fillOpacity: 1 };
    pinsRef.current.clearLayers();
    const pts = places.filter(p => p.lat && p.lng);
    pts.forEach(p => {
      L.circleMarker([p.lat, p.lng], pin).addTo(pinsRef.current)
        .bindPopup(`<b>${p.name}</b><br/><small>${p.area || ""}</small><br/><a href="${import.meta.env.BASE_URL}places/${p.id}">Open</a>`);
    });
    if (pts.length) mapRef.current.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lng])).pad(0.2));
  }, [places]);

  return <div ref={ref} className="pl-map" />;
}

function SaveRow({ name, saved, visited, onSave, onVisit, children }: {
  name: string; saved: boolean; visited: boolean; onSave: () => void; onVisit: () => void; children?: React.ReactNode;
}) {
  return (
    <div className="statusrow">
      <button className={saved ? "on" : ""} onClick={onSave} title="Want to go" aria-label={`Want to go: ${name}`} aria-pressed={saved}><Bookmark size={16} strokeWidth={1.5} aria-hidden /></button>
      <button className={visited ? "on" : ""} onClick={onVisit} title="Been" aria-label={`Been: ${name}`} aria-pressed={visited}><Check size={16} strokeWidth={1.5} aria-hidden /></button>
      {children}
    </div>
  );
}

function PlaceCard({ p, saved, visited, onSave, onVisit }: {
  p: PlaceItem; saved: boolean; visited: boolean; onSave: () => void; onVisit: () => void;
}) {
  const sc = p.scores ? Math.round((p.scores.b + p.scores.u + p.scores.v + p.scores.l) / 4 * 10) / 5 : null;
  const photo = useLivePhoto(p);
  const [imgFailed, setImgFailed] = useState(false);
  // reset the failure flag whenever the resolved photo URL changes (self-heal)
  useEffect(() => { setImgFailed(false); }, [photo]);
  return (
    <div className="dc-card">
      <Link href={`/places/${p.id}`} className="card-link">
        <div className="dc-photo">
          {photo && !imgFailed
            ? <img className="dc-photo-img loaded" src={photo} alt="" loading="lazy" onError={() => setImgFailed(true)} />
            : <div className="dc-photo-placeholder"><KindIcon kind="place" size={56} /></div>}
        </div>
        <h3 className="dc-name">{p.name}</h3>
        <p className="dc-meta"><span>{p.area || p.city}</span>{sc !== null && <span title="Our score out of 10">{sc.toFixed(1)}</span>}</p>
        {p.vibe && <p className="pl-vibe">{p.vibe}</p>}
        <p>{[p.dur && `${humanMin(p.dur)}`, p.crowd && `${p.crowd.toLowerCase()} crowds`, p.price].filter(Boolean).join(", ")}</p>
      </Link>
      <SaveRow name={p.name} saved={saved} visited={visited} onSave={onSave} onVisit={onVisit} />
    </div>
  );
}

function PaginatedPlaceGrid({ items, saved, visited, toggleSave, toggleVisit, shelf }: {
  items: PlaceItem[]; saved: Record<number, boolean>; visited: Record<number, boolean>;
  toggleSave: (id: number) => void; toggleVisit: (id: number) => void; shelf?: boolean;
}) {
  const [vis, setVis] = useState(30);
  useEffect(() => { setVis(30); }, [items]);
  return (
    <>
      <div className={shelf ? "dc-grid shelf" : "dc-grid"}>
        {items.slice(0, vis).map(p => (
          <PlaceCard key={p.id} p={p} saved={!!saved[p.id]} visited={!!visited[p.id]}
            onSave={() => toggleSave(p.id)} onVisit={() => toggleVisit(p.id)} />
        ))}
      </div>
      {items.length > vis && (
        <div className="dc-viewmore-wrap"><button className="btn" onClick={() => setVis(v => v + 30)}>Show more</button></div>
      )}
    </>
  );
}

// ─── Live Google place ───────────────────────────────────────────────────────

function LivePlaceCard({ p, saved, visited, onSave, onVisit }: {
  p: LivePlace; saved: boolean; visited: boolean; onSave: () => void; onVisit: () => void;
}) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${p.place_id}`;
  return (
    <div className="dc-card">
      <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="card-link">
        <div className="dc-photo">
          {p.photo_url
            ? <img className="dc-photo-img loaded" src={p.photo_url} alt="" loading="lazy" />
            : <div className="dc-photo-placeholder"><KindIcon kind="place" size={56} /></div>}
        </div>
        <h3 className="dc-name">{p.name}</h3>
        <p>{p.short_address}</p>
        {p.rating && <p>{p.rating.toFixed(1)} on Google{p.user_rating_count ? `, ${p.user_rating_count.toLocaleString("en-US")} ratings` : ""}</p>}
      </a>
      <SaveRow name={p.name} saved={saved} visited={visited} onSave={onSave} onVisit={onVisit} />
    </div>
  );
}

// ─── Perfect Day ────────────────────────────────────────────────────────────

const DAY_TYPES = [
  { id: "romantic",  label: "Romantic evening",    moods: ["romantic"],         styles: [] as string[], crowd: "",    startHour: 17, outfit: "Dress up a little. The evening may end at dinner.", tip: "Book a restaurant for the end of the day now; tables fill after 7pm." },
  { id: "calm",      label: "Quiet & restorative",  moods: ["calm"],             styles: [] as string[], crowd: "Low", startHour: 10, outfit: "Comfortable layers.", tip: "Weekdays are twice as good at these spots; avoid the weekend rush." },
  { id: "iconic",    label: "Iconic first-timer",   moods: ["iconic","beautiful"],styles: [] as string[], crowd: "",    startHour: 10, outfit: "Comfortable shoes. You'll walk a lot.", tip: "Arrive 20 minutes before each venue opens to beat the first rush." },
  { id: "art",       label: "Art & culture",         moods: ["beautiful"],        styles: ["Culture"],    crowd: "",    startHour: 10, outfit: "Smart casual.", tip: "Many museums are free on Friday evenings after 4pm." },
  { id: "photo",     label: "Golden-hour photo",     moods: ["photo"],            styles: ["Photography"],crowd: "",    startHour: 15, outfit: "Light layers you can move in.", tip: "Check tonight's sunset time and be at your last stop 30 minutes before." },
] as const;

const DURATIONS = [
  { id: "few",  label: "A few hours",  stops: 2, dinner: false },
  { id: "half", label: "Half a day",   stops: 3, dinner: false },
  { id: "full", label: "Full day",     stops: 4, dinner: true  },
];

function fmtTime(h: number, m: number) {
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${h12}:${String(m).padStart(2, "0")} ${ap}`;
}

function humanMin(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), mm = m % 60;
  return mm ? `${h}h ${mm}m` : `${h}h`;
}

// ── Feasibility engine: profiles, water-aware travel, time-budgeted routing ──
type LL = { lat: number; lng: number };
function haversineKm(a: LL, b: LL): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const ISLAND_RE = /\b(governors island|liberty island|ellis island|roosevelt island|randall'?s island|city island)\b/i;
function isWaterPlace(p: PlaceItem): boolean {
  if (/little island/i.test(p.name)) return false;
  return ISLAND_RE.test(`${p.name} ${p.area || ""}`) || (/\btram\b/i.test(p.name) && /east river|island/i.test(`${p.name} ${p.area || ""}`));
}

// Realistic "time consumed" at a place: entry/queue + visit + exit/return.
type Profile = { cat: string; dwell: number; accessIn: number; accessOut: number; water: boolean; roundTrip: boolean; total: number; note: string };
function profilePlace(p: PlaceItem): Profile {
  const hay = `${p.name} ${p.area || ""} ${p.vibe || ""}`;
  const littleIsland = /little island/i.test(p.name);
  let cat = "attraction", accessIn = 8, accessOut = 5, minDwell = 45, water = false, roundTrip = false, note = "";
  if (!littleIsland && (ISLAND_RE.test(hay) || (/\btram\b/i.test(p.name) && /east river|island/i.test(hay)))) {
    cat = "island"; accessIn = 25; accessOut = 30; minDwell = 75; water = true; roundTrip = true;
    note = "You go and return by tram or ferry, so allow time";
  } else if (/observator|observation|top of the rock|empire state|one world|summit|the edge|\bdeck\b|tallest/i.test(hay)) {
    cat = "observation"; accessIn = 25; accessOut = 15; minDwell = 50;
    note = "Timed entry, with security and an elevator queue";
  } else if (/\b(the met\b|metropolitan museum|moma|museum of modern|natural history|guggenheim|whitney|brooklyn museum|the frick|frick collection|morgan library)\b/i.test(hay) || (/museum/i.test(hay) && (p.dur || 0) >= 120)) {
    cat = "museum_major"; accessIn = 15; accessOut = 10; minDwell = 120;
    note = "A big museum, so give it time";
  } else if (/museum|gallery|collection|cloisters/i.test(hay)) {
    cat = "museum"; accessIn = 12; accessOut = 8; minDwell = 70;
  } else if (/market|food hall|seaport/i.test(hay)) {
    cat = "market"; accessIn = 5; accessOut = 5; minDwell = 40;
  } else if (/park|garden|promenade|high ?line|conservatory|botanic/i.test(hay)) {
    cat = "park"; accessIn = 5; accessOut = 5; minDwell = 40;
  } else if (/bridge|terminal|square|cathedral|library|memorial|center/i.test(hay)) {
    cat = "landmark"; accessIn = 6; accessOut = 5; minDwell = 30;
  }
  const dwell = Math.min(240, Math.max(minDwell, p.dur || minDwell));
  return { cat, dwell, accessIn, accessOut, water, roundTrip, total: accessIn + dwell + accessOut, note };
}

export type TravelOpt = { mode: "walk" | "transit" | "car" | "ferry"; label: string; min: number };
export type TravelLeg = { km: number; mi: number; opts: TravelOpt[] };
function travelOptions(a: PlaceItem, b: PlaceItem): TravelLeg | null {
  if (!a.lat || !a.lng || !b.lat || !b.lng) return null;
  const straight = haversineKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
  const km = straight * 1.35;   // detour factor — streets/transit aren't straight lines
  const mi = straight * 0.621371;
  const water = isWaterPlace(a) || isWaterPlace(b);
  const opts: TravelOpt[] = [];
  if (!water && km <= 2.6) opts.push({ mode: "walk", label: "Walk", min: Math.max(2, Math.round((km / 4.8) * 60)) });
  opts.push({ mode: "transit", label: "Transit", min: Math.max(6, Math.round((km / 15) * 60) + 7 + (water ? 8 : 0)) });
  opts.push({ mode: "car", label: "Car", min: Math.max(4, Math.round((km / 20) * 60) + 5) });
  if (water) opts.push({ mode: "ferry", label: "Ferry", min: Math.max(10, Math.round((km / 22) * 60) + 12) });
  opts.sort((x, y) => x.min - y.min);   // fastest first = the recommended mode
  return { km: straight, mi, opts };
}

type DayStop = { start: number; href?: string; time: string; name: string; desc: string; area: string; lat: number | null; lng: number | null; stopMin: number; note: string; roundTrip: boolean; travel: TravelLeg | null };

const DAY_END_MIN = 23 * 60;   // never schedule past ~11pm
const DUR_BUDGET: Record<string, number> = { few: 210, half: 360, full: 540 };
const DUR_CAP: Record<string, number> = { few: 3, half: 4, full: 5 };
const nrmName = (x: string) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");

function buildItinerary(places: PlaceItem[], typeId: string, durId: string, addDinner: boolean) {
  const dt = DAY_TYPES.find(d => d.id === typeId)!;
  const cap = DUR_CAP[durId] || 4;
  const budget = Math.min(DUR_BUDGET[durId] || 360, DAY_END_MIN - dt.startHour * 60);

  const scored = places
    .map(p => ({
      p,
      score: dt.moods.filter(m => p.moods?.includes(m)).length * 3
           + dt.styles.filter(s => p.styles?.includes(s)).length * 2
           + (dt.crowd === "Low" && p.crowd === "Low" ? 2 : 0),
    }))
    .filter(s => s.score > 0 && s.p.lat && s.p.lng)
    .sort((a, b) => b.score - a.score);

  let selected: PlaceItem[];
  if (scored.length >= 1) {
    const pool = scored.slice(0, 18).map(s => s.p);
    const anchor = pool[0];
    const isDup = (cand: PlaceItem, route: PlaceItem[]) => route.some(r =>
      haversineKm({ lat: cand.lat!, lng: cand.lng! }, { lat: r.lat!, lng: r.lng! }) < 0.2 || nrmName(cand.name) === nrmName(r.name));
    const route: PlaceItem[] = [anchor];
    let used = profilePlace(anchor).total;
    const rem = pool.slice(1);
    while (route.length < cap && rem.length) {
      const last = route[route.length - 1];
      rem.sort((a, b) =>
        haversineKm({ lat: last.lat!, lng: last.lng! }, { lat: a.lat!, lng: a.lng! })
        - haversineKm({ lat: last.lat!, lng: last.lng! }, { lat: b.lat!, lng: b.lng! }));
      let chosen = -1;
      for (let i = 0; i < rem.length; i++) {
        if (isDup(rem[i], route)) continue;
        const leg = travelOptions(last, rem[i]);
        const legMin = leg && leg.opts.length ? leg.opts[0].min : 20;
        const cost = legMin + profilePlace(rem[i]).total;
        if (used + cost <= budget) { chosen = i; used += cost; break; }
      }
      if (chosen < 0) break;
      route.push(rem.splice(chosen, 1)[0]);
    }
    selected = route;
  } else {
    selected = [];
  }

  let hour = dt.startHour, min = 0;
  const stops_out: DayStop[] = selected.map((p, i) => {
    const pr = profilePlace(p);
    const time = fmtTime(hour, min);
    const travel = i < selected.length - 1 ? travelOptions(p, selected[i + 1]) : null;
    const legMin = travel && travel.opts.length ? travel.opts[0].min : 0;
    // Times land on the quarter hour, the same grid the day plan uses.
    const start = hour * 60 + min;
    const total = Math.ceil((min + pr.total + legMin) / 15) * 15;
    hour += Math.floor(total / 60);
    min = total % 60;
    return { start, href: `/places/${p.id}`, time, name: p.name, desc: p.vibe || "", area: p.area || "", lat: p.lat ?? null, lng: p.lng ?? null, stopMin: pr.total, note: pr.note, roundTrip: pr.roundTrip, travel };
  });

  if (addDinner && selected.length) {
    const lastPlace = selected[selected.length - 1];
    const dinnerName = lastPlace?.dinner || "a restaurant near your last stop";
    stops_out.push({ start: hour * 60 + min, time: fmtTime(hour, min), name: "Dinner", desc: dinnerName, area: "", lat: null, lng: null, stopMin: 0, note: "", roundTrip: false, travel: null });
  }

  return { stops: stops_out, outfit: dt.outfit, tip: dt.tip };
}

function travelText(leg: TravelLeg): string {
  const dist = leg.mi < 0.6 ? `${Math.round(leg.km * 1000)} m` : `${leg.mi.toFixed(1)} mi`;
  return `${dist}: ${leg.opts.map(o => `${o.label.toLowerCase()} ${o.min} min`).join(", ")}`;
}

function weatherDayNote(dayTypeId: string, code: number | null, temp: number | null): string | null {
  if (code === null || temp === null) return null;
  const isRain = [51,53,55,61,63,65,80,81,82,95,96,99].includes(code);
  const isSnow = [71,73,75,77].includes(code);
  const isClear = code <= 2;
  const warm = temp >= 68;
  const hot = temp >= 85;
  const cold = temp < 45;

  if (dayTypeId === "photo") {
    if (isRain) return "Rainy skies. Diffused light can be stunning; bring an umbrella and lean into moody shots.";
    if (isSnow) return "Snow on the ground. Golden hour will be soft and magical.";
    if (isClear && warm) return "Clear skies. Your golden-hour stops will shine.";
    return "Check tonight's sunset time for the best light windows.";
  }
  if (dayTypeId === "romantic") {
    if (isRain) return "Rainy evening. Perfect for slowing down inside; lean into candlelit venues.";
    if (isClear && warm) return "Clear and warm. Beautiful evening to linger outside.";
    return "Mild evening. A light layer and you're set.";
  }
  if (dayTypeId === "calm") {
    if (isRain || isSnow) return "Quiet, grey day. Perfect for this kind of slow exploration.";
    if (cold) return "Cold but crisp. The uncrowded spots will feel especially peaceful.";
    return "Comfortable conditions. Ideal for moving at a gentle pace.";
  }
  if (dayTypeId === "iconic") {
    if (isRain) return "Bring an umbrella. The iconic spots are worth it in any weather.";
    if (hot) return "Very warm. Start early and take breaks in the shade.";
    if (isClear) return "Perfect visibility. Great day for skyline views.";
    return "Good conditions for covering ground across the city.";
  }
  if (dayTypeId === "art") {
    if (isRain) return "Rainy day. Couldn't be more perfect for galleries and museums.";
    if (isClear && warm) return "Nice out, but the interiors are the point today.";
    return "Comfortable day to move between indoor spaces.";
  }
  return null;
}

function PlanDay({ places, wxText, wxRaw, onClose }: { places: PlaceItem[]; wxText: string | null; wxRaw: { code: number; temp: number } | null; onClose: () => void }) {
  const add = useAddToDay();
  const [dayType, setDayType] = useState<string>("iconic");
  const [durId, setDurId] = useState<string>("half");

  const itinerary = useMemo(
    () => buildItinerary(places, dayType, durId, DURATIONS.find(d => d.id === durId)!.dinner),
    [places, dayType, durId],
  );
  const { stops } = itinerary;
  // A day that should already have started goes on tomorrow.
  const now = new Date();
  const late = stops.length > 0 && stops[0].start < nowMinutes(now);
  const day = late ? shiftKey(todayKey(now), 1) : todayKey(now);

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="pd">
        <DialogHeader>
          <DialogTitle>Plan a whole day</DialogTitle>
          <DialogDescription>A route with real travel time between stops.</DialogDescription>
        </DialogHeader>

        <div className="pd-pick" role="group" aria-label="Kind of day">
          {DAY_TYPES.map(dt => <button key={dt.id} className="chip" aria-pressed={dayType === dt.id} onClick={() => setDayType(dt.id)}>{dt.label}</button>)}
        </div>
        <div className="seg" role="group" aria-label="How long">
          {DURATIONS.map(d => <button key={d.id} aria-pressed={durId === d.id} onClick={() => setDurId(d.id)}>{d.label}</button>)}
        </div>

        {stops.length === 0 ? (
          <div className="empty"><p>We don't know enough places for that kind of day yet. Try another.</p></div>
        ) : (
          <>
            <ol className="pd-stops" key={`${dayType}-${durId}`}>
              {stops.map((stop, i) => (
                <Fragment key={i}>
                  <li className="pd-stop">
                    <span className="pd-time">{stop.time}</span>
                    <div>
                      <h3>{stop.name}</h3>
                      <p>{[stop.area, stop.stopMin > 0 && `about ${humanMin(stop.stopMin)}`].filter(Boolean).join(", ") || stop.desc}</p>
                      {stop.note && <p>{stop.note}</p>}
                    </div>
                  </li>
                  {stop.travel && <li className="pd-leg">{travelText(stop.travel)}</li>}
                </Fragment>
              ))}
            </ol>
            <dl className="pd-notes">
              <div><dt>Wear</dt><dd>{itinerary.outfit}</dd></div>
              {(weatherDayNote(dayType, wxRaw?.code ?? null, wxRaw?.temp ?? null) ?? wxText) && (
                <div><dt>Weather</dt><dd>{weatherDayNote(dayType, wxRaw?.code ?? null, wxRaw?.temp ?? null) ?? wxText}</dd></div>
              )}
              <div><dt>Tip</dt><dd>{itinerary.tip}</dd></div>
            </dl>
            <button
              className="btn btn-primary btn-lg"
              onClick={() => {
                add(stops.map(st => ({
                  kind: st.href ? "place" as const : "table" as const,
                  title: st.name, sub: st.area || st.desc, href: st.href, start: st.start, dur: st.stopMin || 90,
                })), day);
                onClose();
              }}
            >
              <CalendarPlus size={18} strokeWidth={1.5} aria-hidden /> Add all to {late ? "tomorrow" : "today"}
            </button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function Places() {
  const { places, loading } = usePlaces();
  const { user } = useAuth();

  const [profStyles, setProfStyles] = useState<string[] | null>(() => getLS<string[] | null>("pl_styles", null));
  const [showTaste, setShowTaste] = useState(() => profStyles === null);
  const [mood, setMood] = useState("all");
  const [view, setView] = useState<"home" | "map" | "saved">("home");
  const [lux, setLux] = useState(false);
  const [city, setCity] = useState("all");
  const [trap, setTrap] = useState(false);
  const [saved, setSaved] = useState<Record<number, boolean>>(() => getLS("pl_saved", {}));
  const [visited, setVisited] = useState<Record<number, boolean>>(() => getLS("pl_visited", {}));
  const [searchQ, setSearchQ] = useState("");
  const [liveResults, setLiveResults] = useState<LivePlace[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveSaved, setLiveSaved] = useState<Record<string, boolean>>(() => getLS("gpl_saved", {}));
  const [liveVisited, setLiveVisited] = useState<Record<string, boolean>>(() => getLS("gpl_visited", {}));
  const liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [wxText, setWxText] = useState<string | null>(null);
  const [wxRaw, setWxRaw] = useState<{ code: number; temp: number } | null>(null);
  const [showPlan, setShowPlan] = useState(false);

  // Cloud sync: backfill local saves once, then merge cloud saves into state.
  useEffect(() => {
    if (!user || places.length === 0) return;
    (async () => {
      await migratePlacesLocal(places);
      const merged = await hydratePlaces();
      setSaved(merged.saved);
      setVisited(merged.visited);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, places.length]);

  function saveTaste(styles: string[]) {
    setProfStyles(styles);
    setLS("pl_styles", styles);
    setShowTaste(false);
  }

  function toggleSave(id: number) {
    const next = { ...saved, [id]: !saved[id] };
    if (!next[id]) delete next[id];
    setSaved(next);
    setLS("pl_saved", next);
    const item = places.find(pl => pl.id === id);
    if (item) void pushSave("places", id, item.name, { saved: !!next[id], visited: !!visited[id] });
  }

  function toggleVisit(id: number) {
    const next = { ...visited, [id]: !visited[id] };
    if (!next[id]) delete next[id];
    setVisited(next);
    setLS("pl_visited", next);
    const item = places.find(pl => pl.id === id);
    if (item) void pushSave("places", id, item.name, { saved: !!saved[id], visited: !!next[id] });
  }

  function snapshotLive(p?: LivePlace) {
    if (!p) return;
    const meta = getLS<Record<string, Partial<LivePlace>>>("gpl_meta", {});
    meta[p.place_id] = {
      place_id: p.place_id, name: p.name, rating: p.rating,
      user_rating_count: p.user_rating_count, short_address: p.short_address,
      address: p.address, photo_url: p.photo_url,
    };
    setLS("gpl_meta", meta);
  }
  function toggleLiveSave(id: string, place?: LivePlace) {
    const next = { ...liveSaved, [id]: !liveSaved[id] };
    if (!next[id]) delete next[id]; else snapshotLive(place);
    setLiveSaved(next); setLS("gpl_saved", next);
  }
  function toggleLiveVisit(id: string, place?: LivePlace) {
    const next = { ...liveVisited, [id]: !liveVisited[id] };
    if (!next[id]) delete next[id]; else snapshotLive(place);
    setLiveVisited(next); setLS("gpl_visited", next);
  }

  // Debounced live Google search
  useEffect(() => {
    if (liveTimer.current) clearTimeout(liveTimer.current);
    const q = searchQ.trim();
    if (!q || q.length < 2) { setLiveResults([]); setLiveLoading(false); return; }
    setLiveLoading(true);
    liveTimer.current = setTimeout(async () => {
      try {
        const r = await fetch(`${API_BASE}/places/explore?q=${encodeURIComponent(q)}`);
        const data = await r.json();
        setLiveResults(Array.isArray(data) ? data : []);
      } catch { setLiveResults([]); }
      setLiveLoading(false);
    }, 700);
    return () => { if (liveTimer.current) clearTimeout(liveTimer.current); };
  }, [searchQ]);

  const cities = useMemo(() => {
    const n = new Map<string, number>();
    places.forEach(p => p.city && n.set(p.city, (n.get(p.city) || 0) + 1));
    return [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [places]);
  // Weather and day routes need one real city, never an average of several.
  const homeCity = city === "all" ? cities[0] : city;
  const inCity = useMemo(() => places.filter(p => !homeCity || p.city === homeCity), [places, homeCity]);

  const matches = useCallback((p: PlaceItem) => {
    if (city !== "all" && p.city !== city) return false;
    if (trap && p.badges?.includes("Tourist Heavy")) return false;
    if (lux && !(p.styles?.includes("Luxury") || p.badges?.includes("Quiet Luxury") || p.badges?.includes("Worth the Price"))) return false;
    if (mood === "all") return true;
    if (mood === "quick") return (p.dur || 999) <= 90;
    if (mood === "avoid-crowds") return p.crowd === "Low";
    if (mood === "classy") return p.styles?.includes("Nightlife") || p.styles?.includes("Luxury") || p.badges?.includes("Quiet Luxury");
    return p.moods?.includes(mood);
  }, [city, trap, lux, mood]);

  const filtered = useMemo(() => places.filter(matches), [places, matches]);

  const sections = useMemo(() => {
    if (!places.length) return [];
    if (mood !== "all") {
      const lbl = MOODS.find(m => m[0] === mood)?.[1] || mood;
      return [{ title: lbl, items: filtered }];
    }
    const byStyle = filtered.filter(p => p.styles?.some((s: string) => profStyles?.includes(s)));
    const base = filtered;
    return ([
      { title: byStyle.length ? "Your kind of place" : "Start here", items: (byStyle.length ? byStyle : base).slice(0, 6) },
      { title: "Best at sunset", items: base.filter(p => p.badges?.includes("Best at Sunset")).slice(0, 6) },
      { title: "Never crowded", items: base.filter(p => p.crowd === "Low").slice(0, 6) },
      { title: "Under 90 minutes", items: base.filter(p => (p.dur || 999) <= 90).slice(0, 6) },
    ] as { title: string; items: PlaceItem[] }[]).filter(s => s.items.length > 0);
  }, [places, filtered, mood, profStyles]);

  useEffect(() => {
    const pts = inCity.filter(p => p.lat && p.lng);
    if (!pts.length) return;
    let alive = true;
    const lat = pts.reduce((s, p) => s + p.lat!, 0) / pts.length;
    const lng = pts.reduce((s, p) => s + p.lng!, 0) / pts.length;
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,weather_code&temperature_unit=fahrenheit`)
      .then(r => r.json())
      .then(d => {
        if (!alive) return;
        const c = d.current.weather_code as number, t = Math.round(d.current.temperature_2m);
        setWxRaw({ code: c, temp: t });
        let note: string;
        if ([95, 96, 99].includes(c)) note = "Stay indoors.";
        else if ([71, 73, 75, 77].includes(c)) note = "Dress warm.";
        else if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c)) note = "A good day for galleries.";
        else if (t >= 88) note = "Look for shade or a museum.";
        else if (t >= 75 && c <= 2) note = "A good day for a rooftop or a park.";
        else if (t >= 55) note = "A good day to walk.";
        else if (t >= 40) note = "Bring a coat.";
        else note = "A good day to be indoors.";
        setWxText(`${t}° and ${WX[c] || "clear"} in ${homeCity} now. ${note}`);
      }).catch(() => {});
    return () => { alive = false; };
  }, [inCity, homeCity]);

  const meta = getLS<Record<string, Partial<LivePlace>>>("gpl_meta", {});
  const asLive = (ids: string[]): LivePlace[] => ids.map(id => ({
    place_id: id, name: meta[id]?.name || "Saved from Google",
    rating: meta[id]?.rating ?? null, user_rating_count: meta[id]?.user_rating_count ?? null,
    address: meta[id]?.address || "", short_address: meta[id]?.short_address || "",
    photo_url: meta[id]?.photo_url ?? null, types: [],
  }));
  const lists = [
    { title: "Want to go", items: places.filter(p => saved[p.id]), live: asLive(Object.keys(liveSaved)) },
    { title: "Been", items: places.filter(p => visited[p.id]), live: asLive(Object.keys(liveVisited)) },
  ].filter(l => l.items.length + l.live.length > 0);
  const mineCount = new Set([...Object.keys(saved), ...Object.keys(visited), ...Object.keys(liveSaved), ...Object.keys(liveVisited)]).size;

  const grid = (items: PlaceItem[], shelf?: boolean) => (
    <PaginatedPlaceGrid shelf={shelf} items={items} saved={saved} visited={visited} toggleSave={toggleSave} toggleVisit={toggleVisit} />
  );
  const liveCard = (p: LivePlace) => (
    <LivePlaceCard key={p.place_id} p={p} saved={!!liveSaved[p.place_id]} visited={!!liveVisited[p.place_id]}
      onSave={() => toggleLiveSave(p.place_id, p)} onVisit={() => toggleLiveVisit(p.place_id, p)} />
  );
  const q = searchQ.toLowerCase().trim();
  const localResults = q ? places.filter(p =>
    p.name?.toLowerCase().includes(q) ||
    p.area?.toLowerCase().includes(q) ||
    p.vibe?.toLowerCase().includes(q) ||
    p.badges?.some((b: string) => b.toLowerCase().includes(q)) ||
    p.styles?.some((s: string) => s.toLowerCase().includes(q))
  ) : [];

  return (
    <div>
      <PageHead title="Places">
        <div className="tabs">
          {([["home", "Discover"], ["map", "Map"], ["saved", "My places"]] as const).map(([v, label]) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
              {label}{v === "saved" && mineCount > 0 && <small>{mineCount}</small>}
            </button>
          ))}
        </div>
      </PageHead>

      <div className="page">
        {view === "saved" && (lists.length === 0 ? (
          <div className="empty">
            <p>Mark a place as want to go or been and it shows up here.</p>
            <button className="btn" onClick={() => setView("home")}>Browse places</button>
          </div>
        ) : lists.map(l => (
          <section key={l.title} className="pl-section">
            <h2 className="dc-mine-head">{l.title} <span>{l.items.length + l.live.length}</span></h2>
            {l.items.length > 0 && grid(l.items)}
            {l.live.length > 0 && <div className="dc-grid" style={{ marginTop: l.items.length ? 40 : 0 }}>{l.live.map(liveCard)}</div>}
          </section>
        )))}

        {view !== "saved" && (
          <>
            {view === "home" && !q && (
              <div className="pl-lead">
                <div>
                  <h2 className="h2">Plan a whole day</h2>
                  <p className="quiet">{wxText || "Pick a kind of day and get a route you can add to your plan."}</p>
                </div>
                <button className="btn btn-primary" disabled={!places.length} onClick={() => setShowPlan(true)}>Plan a day</button>
              </div>
            )}

            <div className="dc-controls-row pl-controls">
              {view === "home" && (
                <input
                  type="search" aria-label="Search places" placeholder="Search by name, area or mood" autoComplete="off"
                  value={searchQ} onChange={e => setSearchQ(e.target.value)} className="dc-search-input"
                />
              )}
              {!(view === "home" && q) && (
                <>
                  {cities.length > 1 && (
                    <select aria-label="City" className="dc-select" value={city} onChange={e => setCity(e.target.value)}>
                      <option value="all">All cities</option>
                      {cities.map(c => <option key={c}>{c}</option>)}
                    </select>
                  )}
                  <select aria-label="Mood" className="dc-select" value={mood} onChange={e => setMood(e.target.value)}>
                    {MOODS.map(([id, lbl]) => <option key={id} value={id}>{id === "all" ? "Any mood" : lbl}</option>)}
                  </select>
                  <button className="chip" aria-pressed={trap} onClick={() => setTrap(v => !v)}>No tourist traps</button>
                  <button className="chip" aria-pressed={lux} onClick={() => setLux(v => !v)}>Luxury only</button>
                  {view === "home" && filtered.length > 0 && (
                    <ChooseForMe
                      noun="place"
                      verb="See this place"
                      pick={ex => choosePlace({
                        candidates: filtered,
                        savedIds: Object.keys(saved).filter(k => saved[Number(k)]).map(Number),
                        visitedIds: Object.keys(visited).filter(k => visited[Number(k)]).map(Number),
                        weather: wxRaw,
                        now: new Date(),
                        exclude: ex,
                      })}
                    />
                  )}
                </>
              )}
            </div>

            {view === "map" && <LeafletMap places={filtered} />}

            {view === "home" && (q ? (
              <>
                {localResults.length > 0 && (
                  <section className="pl-section">
                    <h2 className="dc-mine-head">In our guide <span>{localResults.length}</span></h2>
                    {grid(localResults)}
                  </section>
                )}
                <section className="pl-section" aria-busy={liveLoading}>
                  <h2 className="dc-mine-head">On Google {liveResults.length > 0 && <span>{liveResults.length}</span>}</h2>
                  {liveLoading ? <p className="quiet" role="status">Searching</p>
                    : liveResults.length > 0 ? <div className="dc-grid">{liveResults.map(liveCard)}</div>
                    : <p className="quiet">Nothing on Google for that.</p>}
                </section>
              </>
            ) : (
              <>
                {showTaste && <TasteForm initial={profStyles ?? []} onSave={saveTaste} onSkip={() => saveTaste(profStyles ?? [])} />}
                {loading && <div className="dc-grid" aria-hidden>{Array.from({ length: 8 }, (_, i) => <div key={i} className="sk" style={{ aspectRatio: "1" }} />)}</div>}
                {!loading && filtered.length === 0 && <div className="empty"><p>{places.length ? "No places match those filters." : "We couldn't load any places. Try again in a minute."}</p></div>}
                {sections.map((sec, i) => (
                  <section key={sec.title} className="pl-section">
                    <h2 className="dc-mine-head">
                      {sec.title}
                      {i === 0 && mood === "all" && !showTaste && <button className="lnk" onClick={() => setShowTaste(true)}>Change what you like</button>}
                    </h2>
                    {grid(sec.items, mood === "all")}
                  </section>
                ))}
              </>
            ))}
          </>
        )}
      </div>

      {showPlan && <PlanDay places={inCity} wxText={wxText} wxRaw={wxRaw} onClose={() => setShowPlan(false)} />}
    </div>
  );
}
