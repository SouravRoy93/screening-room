import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { stampDiningFlag } from "@/lib/followups";
import { resyUrl, openTableUrl, mapsUrl, nextSaturday } from "@/lib/handoffs";
import { AddToCalendar } from "@/components/add-to-calendar";
import { WatchButton } from "@/components/watch-button";
import { Link, useParams } from "wouter";
import { PageHead } from "@/components/page-head";
import { AddToDay } from "@/components/add-to-day";
import { tablePlan } from "@/components/command-palette";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Bookmark, CalendarCheck, Check, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useDining } from "@/hooks/use-catalog";
import { pushSave } from "@/lib/cloud-saves";
import type { DiningItem } from "@/types";

const API_BASE = import.meta.env.VITE_API_URL || "";

interface PlacesData {
  place_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  website: string | null;
  maps_url: string | null;
  rating: number | null;
  user_rating_count: number | null;
  today_hours: string | null;
  all_hours: string[];
  photos: string[];
  reviews: {
    author: string;
    rating: number;
    text: string;
    relativeTime: string;
  }[];
}

const TAG_OPTIONS = [
  "Must try", "Romantic", "Great for groups", "Date night",
  "Business lunch", "Hidden gem", "Worth the splurge", "Take visitors here",
];

function StarRow({ rating }: { rating: number }) {
  return (
    <span className="rev-stars"><Star size={14} strokeWidth={1.5} aria-hidden /> {rating} of 5</span>
  );
}

function MoreLikeThis({ current, dining }: { current: DiningItem; dining: DiningItem[] }) {
  const similar = useMemo(() => {
    return dining
      .filter(d => d.id !== current.id)
      .map(d => ({
        d,
        score:
          (d.cuisine === current.cuisine ? 4 : 0) +
          (d.format === current.format ? 3 : 0) +
          (d.price === current.price ? 1 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(s => s.d);
  }, [current, dining]);

  const [thumbs, setThumbs] = useState<Record<number, string | null>>({});

  useEffect(() => {
    if (similar.length === 0) return;
    setThumbs({});
    similar.forEach(d => {
      fetch(
        `${API_BASE}/places/thumbnail/${d.id}?name=${encodeURIComponent(d.name)}&neighborhood=${encodeURIComponent(d.neighborhood || "")}&borough=${encodeURIComponent((d as any).borough || "")}`
      )
        .then(r => r.ok ? r.json() : null)
        .then((data: { photo_url: string | null } | null) => {
          if (data?.photo_url) {
            setThumbs(prev => ({ ...prev, [d.id]: data.photo_url }));
          }
        })
        .catch(() => {});
    });
  }, [similar]);

  if (similar.length === 0) return null;

  return (
    <div className="ddp-more-section">
      <h2 className="mdp-section-label">More like this</h2>
      <div className="ddp-more-grid">
        {similar.map(d => (
          <Link key={d.id} className="ddp-more-card" href={`/dining/${d.id}`}>
            <div className="ddp-more-thumb">
              {thumbs[d.id] ? (
                <img src={thumbs[d.id]!} alt="" className="ddp-more-thumb-img" loading="lazy" onError={() => setThumbs(prev => ({ ...prev, [d.id]: null }))} />
              ) : (
                <div className="ddp-more-thumb-placeholder" />
              )}
            </div>
            <div className="ddp-more-info">
              <span className="ddp-more-name">{d.name}</span>
              <span className="ddp-more-meta">{[d.cuisine, d.neighborhood].filter(Boolean).join(", ")}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function DiningDetailPage() {
  const params = useParams<{ id: string }>();
  const { dining } = useDining();

  const isLive = params.id === "live" || params.id === undefined;
  const id = isLive ? 0 : Number(params.id);

  // For live results, pull name/neighborhood/place_id from query string
  const liveParams = useMemo(() => {
    if (!isLive) return null;
    const sp = new URLSearchParams(window.location.search);
    return {
      name: sp.get("name") || "",
      neighborhood: sp.get("neighborhood") || "",
      address: sp.get("address") || "",
      place_id: sp.get("place_id") || "",
    };
  }, [isLive]);

  const storageKey = isLive
    ? `live-${liveParams?.name?.toLowerCase().replace(/\s+/g, "-")}`
    : id;
  const savedKey = `sr_dining_saved_${storageKey}`;
  const visitedKey = `sr_dining_visited_${storageKey}`;
  const bookedKey = `sr_dining_booked_${storageKey}`;
  const notesKey = `sr_dining_notes_${storageKey}`;
  const dishKey = `sr_dining_dish_${storageKey}`;
  const withKey = `sr_dining_with_${storageKey}`;
  const tagsKey = `sr_dining_tags_${storageKey}`;

  const [restaurant, setRestaurant] = useState<DiningItem | null>(null);
  const [places, setPlaces] = useState<PlacesData | null>(null);
  const [placesLoading, setPlacesLoading] = useState(true);

  const [saved, setSaved] = useState(false);
  const [visited, setVisited] = useState(false);
  const [booked, setBooked] = useState(false);

  const [notes, setNotes] = useState("");
  const [dish, setDish] = useState("");
  const [withWho, setWithWho] = useState("");
  const [tags, setTags] = useState<Set<string>>(new Set());
  const [notesSaved, setNotesSaved] = useState(false);
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [expandedReviews, setExpandedReviews] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (isLive && liveParams?.name) {
      setRestaurant({
        id: 0,
        name: liveParams.name,
        cuisine: "",
        format: "",
        neighborhood: liveParams.neighborhood,
        borough: "",
        price: 0,
        rope: 0,
        occasion: [],
        recognition: "",
        signature: "",
        blurb: "",
      });
    } else if (!isLive && dining.length > 0) {
      setRestaurant(dining.find(d => d.id === id) || null);
    }
  }, [dining, id, isLive, liveParams]);

  useEffect(() => {
    setSaved(localStorage.getItem(savedKey) === "1");
    setVisited(localStorage.getItem(visitedKey) === "1");
    setBooked(localStorage.getItem(bookedKey) === "1");
    setNotes(localStorage.getItem(notesKey) || "");
    setDish(localStorage.getItem(dishKey) || "");
    setWithWho(localStorage.getItem(withKey) || "");
    const t = localStorage.getItem(tagsKey);
    setTags(t ? new Set(JSON.parse(t)) : new Set());
  }, [savedKey, visitedKey, bookedKey, notesKey, dishKey, withKey, tagsKey]);

  const fetchPlaces = useCallback(async (r: DiningItem) => {
    setPlacesLoading(true);
    try {
      const url = `${API_BASE}/places/restaurant/${r.id}?name=${encodeURIComponent(r.name)}&neighborhood=${encodeURIComponent(r.neighborhood || "")}&borough=${encodeURIComponent(r.borough || "")}`;
      const res = await fetch(url);
      if (res.ok) setPlaces(await res.json());
    } catch { /* silent */ }
    setPlacesLoading(false);
  }, []);

  useEffect(() => {
    if (restaurant) fetchPlaces(restaurant);
  }, [restaurant, fetchPlaces]);

  // Mirror flags + journal to Supabase (curated items only; live results stay local)
  const syncCloud = useCallback((flags: { saved: boolean; booked: boolean; visited: boolean }, journal?: { notes: string; dish: string; withWho: string; tags: string[] }) => {
    if (isLive || !restaurant || !restaurant.id) return;
    void pushSave("dining", restaurant.id, restaurant.name, flags, journal && {
      notes: journal.notes || undefined,
      dish: journal.dish || undefined,
      withWho: journal.withWho || undefined,
      tags: journal.tags.length ? journal.tags : undefined,
    });
  }, [isLive, restaurant]);

  const persistNotes = useCallback(() => {
    localStorage.setItem(notesKey, notes);
    localStorage.setItem(dishKey, dish);
    localStorage.setItem(withKey, withWho);
    localStorage.setItem(tagsKey, JSON.stringify([...tags]));
    syncCloud({ saved, booked, visited }, { notes, dish, withWho, tags: [...tags] });
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 1500);
  }, [notes, dish, withWho, tags, notesKey, dishKey, withKey, tagsKey, saved, booked, visited, syncCloud]);

  const autoSave = (fn: () => void) => {
    if (notesTimer.current) clearTimeout(notesTimer.current);
    fn();
    notesTimer.current = setTimeout(persistNotes, 1200);
  };

  const toggleTag = (tag: string) => {
    setTags(prev => {
      const next = new Set(prev);
      next.has(tag) ? next.delete(tag) : next.add(tag);
      localStorage.setItem(tagsKey, JSON.stringify([...next]));
      return next;
    });
  };

  const photos = places?.photos || [];
  const r = restaurant;

  return (
    <div className="ddp-root">
      <PageHead back={{ label: "Dining", href: "/dining" }} />

      <div className="ddp-photo-strip">
        {placesLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="ddp-photo-cell ddp-shimmer" />
          ))
        ) : photos.length > 0 ? (
          photos.slice(0, 5).map((src, i) => (
            <button key={i} className="ddp-photo-cell" aria-label={`Photo ${i + 1} of ${photos.length}`} onClick={() => setLightboxIdx(i)}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))
        ) : (
          <div className="ddp-photo-strip-empty">No photos for this one</div>
        )}
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="ddp-content">

        {/* Rating + Name */}
        <div className="ddp-name-block">
          <h1 className="ddp-title">{r?.name || " "}</h1>
          <p className="ddp-subtitle">
            <span>{[r?.cuisine, r?.format].filter(Boolean).join(", ")}</span>
            {places?.rating && (
              <span className="mdp-vote">
                <Star size={14} strokeWidth={1.5} aria-hidden /> {places.rating.toFixed(1)} on Google
                {places.user_rating_count && <small>{places.user_rating_count.toLocaleString("en-US")} ratings</small>}
              </span>
            )}
          </p>
        </div>

        {/* Action buttons — Want to go / Booked / Been here */}
        <div className="mdp-actions">
          {r && <AddToDay item={isLive ? { kind: "table", title: r.name, sub: r.neighborhood, dur: 120 } : tablePlan(r)} />}
          <div className="mdp-status-row">
          <button
            className="mdp-status-btn" aria-pressed={saved}
            onClick={() => { setSaved(v => { localStorage.setItem(savedKey, !v ? "1" : "0"); stampDiningFlag(storageKey, "saved", !v); syncCloud({ saved: !v, booked, visited }); return !v; }); }}
          >
            <Bookmark size={16} strokeWidth={1.5} aria-hidden />
            Want to go
          </button>
          <button
            className="mdp-status-btn" aria-pressed={booked}
            onClick={() => { setBooked(v => { localStorage.setItem(bookedKey, !v ? "1" : "0"); stampDiningFlag(storageKey, "booked", !v); syncCloud({ saved, booked: !v, visited }); return !v; }); }}
          >
            <CalendarCheck size={16} strokeWidth={1.5} aria-hidden />
            Booked
          </button>
          <button
            className="mdp-status-btn" aria-pressed={visited}
            onClick={() => { setVisited(v => { localStorage.setItem(visitedKey, !v ? "1" : "0"); stampDiningFlag(storageKey, "visited", !v); syncCloud({ saved, booked, visited: !v }); return !v; }); }}
          >
            <Check size={16} strokeWidth={1.5} aria-hidden />
            Been
          </button>
          </div>
        </div>

        {/* From intent to action — booking handoffs (roadmap #10) */}
        {r && (
          <div className="ho-row">
            <a className="btn" href={resyUrl(r.name)} target="_blank" rel="noopener noreferrer">Resy</a>
            <a className="btn" href={openTableUrl(r.name, r.city || "New York")} target="_blank" rel="noopener noreferrer">OpenTable</a>
            <a className="btn" href={mapsUrl(`${r.name} ${places?.address || r.neighborhood || r.city || "New York"}`)} target="_blank" rel="noopener noreferrer">Maps</a>
            <AddToCalendar
              defaultWhen={nextSaturday(19, 30)}
              makeEvent={when => ({
                title: `Dinner at ${r.name}`,
                start: when,
                durationMin: 120,
                location: places?.address || [r.neighborhood, r.city || "New York"].filter(Boolean).join(", "),
                description: [
                  r.signature && `Order: ${r.signature}`,
                  r.dress && `Dress: ${r.dress}`,
                  r.arrival && `Arrival: ${r.arrival}`,
                  r.bestTables && `Best tables: ${r.bestTables}`,
                ].filter(Boolean).join("\n"),
              })}
            />
            {/* Table Watch (roadmap #8) — tell me when I can actually book it. */}
            <WatchButton
              kind="table"
              refId={r.id}
              title={r.name}
              subtitle={[r.cuisine, r.neighborhood].filter(Boolean).join(", ")}
              askForDate
            />
          </div>
        )}

        {/* Info table */}
        <div className="ddp-info-table">
          {places?.address && (
            <div className="ddp-info-row">
              <span className="ddp-info-key">Address</span>
              <span className="ddp-info-val">{places.address}</span>
            </div>
          )}
          {places?.today_hours && (
            <div className="ddp-info-row">
              <span className="ddp-info-key">Today</span>
              <span className="ddp-info-val">{places.today_hours}</span>
            </div>
          )}
          {places?.website && (
            <div className="ddp-info-row">
              <span className="ddp-info-key">Website</span>
              <a href={places.website} target="_blank" rel="noopener noreferrer" className="ddp-info-link">
                {places.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
              </a>
            </div>
          )}
          {places?.maps_url && (
            <div className="ddp-info-row">
              <span className="ddp-info-key">Maps</span>
              <a href={places.maps_url} target="_blank" rel="noopener noreferrer" className="ddp-info-link">
                Open in Google Maps
              </a>
            </div>
          )}
          {!placesLoading && !places && r && (
            <>
              <div className="ddp-info-row">
                <span className="ddp-info-key">Location</span>
                <span className="ddp-info-val">{r.neighborhood}{r.borough ? `, ${r.borough}` : ""}</span>
              </div>
            </>
          )}
        </div>

        {/* Our take — curated traits & scores */}
        {r && (r.scores || r.signature || r.recognition || (r.occasion && r.occasion.length > 0) || r.chef) && (
          <section className="mdp-section">
            <h2 className="mdp-section-label">Our take</h2>
            {r.recognition && <p className="ddp-lead">{r.recognition}</p>}
            {r.signature && (
              <p className="ddp-lead"><span>What to order</span> {r.signature}</p>
            )}

            <dl className="facts">
              {([
                ["Reservation", r.rope ? ["Walk-in", "Walk-in", "Easy to book", "Plan ahead", "Hard to get", "Near impossible"][Math.min(5, r.rope)] : ""],
                ["Noise", r.noise || ""],
                ["Dress", r.dress || ""],
                ["Best tables", r.bestTables || ""],
                ["Getting there", r.arrival || ""],
                ["Private dining", r.privateDining || ""],
                ["Chef", r.chef || ""],
                ["Good for", (r.occasion || []).join(", ")],
              ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>

            {r.scores && (
              <div className="scores">
                {([
                  ["Food", r.scores.food], ["Service", r.scores.service], ["Ambiance", r.scores.ambiance],
                  ["Beverage", r.scores.beverage], ["View", r.scores.view], ["Value", r.scores.value],
                  ["Privacy", r.scores.privacy], ["Clientele", r.scores.clientele], ["Consistency", r.scores.consistency],
                  ["Romantic", r.scores.romantic], ["Business", r.scores.business],
                ] as [string, number | undefined][]).filter((x): x is [string, number] => typeof x[1] === "number").map(([k, v]) => (
                  <div key={k} className="score">
                    <span>{k}</span>
                    <i aria-hidden><b style={{ width: `${v * 20}%` }} /></i>
                    <span>{v} of 5</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Your Notes */}
        <div className="ddp-notes-card">
          <h2 className="mdp-section-label">
            Your notes
            {notesSaved && <small role="status">Saved</small>}
          </h2>
          <textarea
            className="ddp-notes-input"
            aria-label="How was it?"
            placeholder="How was it?"
            value={notes}
            onChange={e => autoSave(() => setNotes(e.target.value))}
            rows={4}
          />
          <input
            className="ddp-notes-line"
            aria-label="Best dishes"
            placeholder="Best dishes, like the duck"
            value={dish}
            onChange={e => autoSave(() => setDish(e.target.value))}
          />
          <input
            className="ddp-notes-line"
            aria-label="Who did you go with?"
            placeholder="Who did you go with?"
            value={withWho}
            onChange={e => autoSave(() => setWithWho(e.target.value))}
          />
          <div className="chips">
            {TAG_OPTIONS.map(tag => (
              <button
                key={tag}
                className="chip"
                aria-pressed={tags.has(tag)}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
          <button className="btn" onClick={persistNotes}>Save notes</button>
        </div>

        {/* Google Reviews — max 3, 4-line clamp, expand on click */}
        {places?.reviews && places.reviews.length > 0 && (
          <div className="ddp-reviews-section">
            <h2 className="mdp-section-label">Google reviews</h2>
            {(showAllReviews ? places.reviews : places.reviews.slice(0, 3)).map((rev, i) => {
              const expanded = expandedReviews.has(i);
              return (
                <div key={i} className="ddp-review-card">
                  <div className="ddp-review-top">
                    <span className="ddp-review-author">{rev.author}</span>
                    <StarRow rating={rev.rating} />
                  </div>
                  <p className={`ddp-review-text${expanded ? " expanded" : ""}`}>{rev.text}</p>
                  <p className="ddp-review-time">
                    {rev.relativeTime}
                    {rev.text.length > 220 && (
                      <button className="lnk" aria-expanded={expanded} onClick={() => setExpandedReviews(prev => {
                        const next = new Set(prev);
                        if (next.has(i)) next.delete(i); else next.add(i);
                        return next;
                      })}>{expanded ? "Show less" : "Read all"}</button>
                    )}
                  </p>
                </div>
              );
            })}
            {places.reviews.length > 3 && (
              <button className="btn" onClick={() => setShowAllReviews(v => !v)}>
                {showAllReviews ? "Show fewer reviews" : `See all ${places.reviews.length} reviews`}
              </button>
            )}
            {places.maps_url && (
              <a href={places.maps_url} target="_blank" rel="noopener noreferrer" className="btn">
                More on Google
              </a>
            )}
          </div>
        )}

        {/* More like this */}
        {restaurant && dining.length > 0 && (
          <MoreLikeThis current={restaurant} dining={dining} />
        )}

        {/* Our blurb + signature if no Places data */}
        {!placesLoading && !places && r && (
          <>
            {r.blurb && (
              <div className="mdp-section">
                <h2 className="mdp-section-label">About</h2>
                <p className="mdp-overview">{r.blurb}</p>
              </div>
            )}
          </>
        )}

      </div>

      {/* Lightbox */}
      <Dialog open={lightboxIdx !== null} onOpenChange={(o) => { if (!o) setLightboxIdx(null); }}>
        <DialogContent
          className="lightbox" aria-describedby={undefined}
          onKeyDown={e => {
            if (lightboxIdx === null) return;
            if (e.key === "ArrowLeft") setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length);
            if (e.key === "ArrowRight") setLightboxIdx((lightboxIdx + 1) % photos.length);
          }}
        >
          <DialogTitle className="sr-only">Photos of {r?.name}</DialogTitle>
          {lightboxIdx !== null && (
            <>
              <img src={photos[lightboxIdx]} alt="" />
              <div className="lightbox-nav">
                <button className="icon-btn" aria-label="Previous photo" onClick={() => setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length)}><ChevronLeft size={20} strokeWidth={1.5} aria-hidden /></button>
                <span>{lightboxIdx + 1} of {photos.length}</span>
                <button className="icon-btn" aria-label="Next photo" onClick={() => setLightboxIdx((lightboxIdx + 1) % photos.length)}><ChevronRight size={20} strokeWidth={1.5} aria-hidden /></button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
