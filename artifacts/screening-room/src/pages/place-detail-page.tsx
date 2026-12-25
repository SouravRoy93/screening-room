import { useState, useEffect } from "react";
import { nextSaturday } from "@/lib/handoffs";
import { AddToCalendar } from "@/components/add-to-calendar";
import { WatchButton } from "@/components/watch-button";
import { useParams } from "wouter";
import { Bookmark, Check, Star } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { AddToDay } from "@/components/add-to-day";
import { placePlan } from "@/components/command-palette";
import { usePlaces } from "@/hooks/use-catalog";
import { useAuth } from "@/hooks/use-auth";
import { NearbyDining } from "@/components/nearby-dining";
import { pushSave } from "@/lib/cloud-saves";

const API_BASE = import.meta.env.VITE_API_URL || "";

interface PlaceLive {
  place_id?: string;
  maps_url: string | null;
  rating: number | null;
  user_rating_count: number | null;
  photos: string[];
  reviews: { author: string; rating: number; text: string; relativeTime: string }[];
}

function getLS<T>(k: string, def: T): T {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; }
}
function setLS(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

export default function PlaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { places, loading } = usePlaces();
  const { user } = useAuth();

  const place = places.find(p => String(p.id) === id);

  const [saved, setSaved] = useState<Record<number, boolean>>(() => getLS("pl_saved", {}));
  const [visited, setVisited] = useState<Record<number, boolean>>(() => getLS("pl_visited", {}));
  const [detail, setDetail] = useState<PlaceLive | null>(null);

  useEffect(() => {
    if (!place) return;
    let alive = true;
    setDetail(null);
    const qs = place.placeId
      ? `placeId=${encodeURIComponent(place.placeId)}`
      : `name=${encodeURIComponent(place.name)}&area=${encodeURIComponent(place.area || "")}`;
    fetch(`${API_BASE}/places/detail?${qs}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (alive && d) setDetail(d); })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place?.id]);

  const heroImg = detail?.photos?.[0] || place?.img || null;

  const isSaved = place ? !!saved[place.id] : false;
  const isVisited = place ? !!visited[place.id] : false;

  function toggleSave() {
    if (!place) return;
    const next = { ...saved, [place.id]: !saved[place.id] };
    if (!next[place.id]) delete next[place.id];
    setSaved(next); setLS("pl_saved", next);
    void pushSave("places", place.id, place.name, { saved: !!next[place.id], visited: !!visited[place.id] });
  }

  function toggleVisit() {
    if (!place) return;
    const next = { ...visited, [place.id]: !visited[place.id] };
    if (!next[place.id]) delete next[place.id];
    setVisited(next); setLS("pl_visited", next);
    void pushSave("places", place.id, place.name, { saved: !!saved[place.id], visited: !!next[place.id] });
  }

  useEffect(() => { window.scrollTo(0, 0); }, [id]);

  if (!place) {
    return (
      <div>
        <PageHead back={{ label: "Places", href: "/places" }} />
        <div className="empty"><p role="status">{loading ? "Loading" : "We couldn't find that place."}</p></div>
      </div>
    );
  }

  return (
    <div>
      <PageHead back={{ label: "Places", href: "/places" }} />

      {/* ── HERO ── */}
      <div className="mdp-hero">
        {heroImg ? (
          <img src={heroImg} alt="" className="mdp-backdrop" />
        ) : (
          <div className="mdp-backdrop-placeholder" />
        )}
        <div className="mdp-hero-gradient" />

        <div className="mdp-hero-content">
          <div className="mdp-hero-meta">
            <h1 className="mdp-title">{place.name}</h1>
            <p className="mdp-meta-row">{[place.area, place.city].filter(Boolean).join(", ")}</p>
            {place.badges?.length > 0 && <p className="mdp-genres">{place.badges.join(", ")}</p>}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div className="mdp-body">
        {place.vibe && <p className="mdp-tagline">{place.vibe}</p>}

        {/* Actions */}
        <div className="mdp-actions">
          <AddToDay item={placePlan(place)} />
          <div className="mdp-status-row">
            <button className="mdp-status-btn" aria-pressed={isSaved} onClick={toggleSave}><Bookmark size={16} strokeWidth={1.5} aria-hidden /> Want to go</button>
            <button className="mdp-status-btn" aria-pressed={isVisited} onClick={toggleVisit}><Check size={16} strokeWidth={1.5} aria-hidden /> Been</button>
          </div>
        </div>

        <div className="ho-row">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name + " " + (place.area || ""))}`}
            target="_blank" rel="noopener noreferrer" className="btn"
          >
            Maps
          </a>
          <AddToCalendar
            defaultWhen={nextSaturday(10, 0)}
            makeEvent={when => ({
              title: `Visit ${place.name}`,
              start: when,
              durationMin: place.dur || 90,
              location: `${place.name}, ${place.area || place.city || "New York"}`,
              description: [
                place.best && `Best time: ${place.best}`,
                place.dress && `Dress: ${place.dress}`,
                place.insider && `Insider: ${place.insider}`,
                place.worth && `Worth it: ${place.worth}`,
              ].filter(Boolean).join("\n"),
            })}
          />
          {/* Table Watch (roadmap #8) — tell me when the weather turns good for this. */}
          <WatchButton
            kind="place"
            refId={place.id}
            title={place.name}
            subtitle={[place.area, place.city || "New York"].filter(Boolean).join(", ")}
          />
        </div>

        {/* Cross-vertical pairing: appears once the user shows interest. */}
        <NearbyDining place={place} userId={user?.id} enabled={isSaved || isVisited} />

        {/* Facts */}
        <dl className="facts">
          {([
            ["Best time",        place.best],
            ["Duration",         place.dur ? `${place.dur} minutes` : ""],
            ["Crowd",            place.crowd],
            ["Price",            place.price],
            ["Dress code",       place.dress],
            ["Hours",            place.hours],
            ["Reservation",      place.resv],
            ["Best photo spot",  place.photo],
            ["Effort",           place.effort || ""],
            ["Accessibility",    place.accessibility || ""],
            ["Best season",      place.seasonal || ""],
            ["Weather",          place.weather || ""],
            ["Nearby",           place.nearby || ""],
            ["Coffee nearby",    place.cafe],
            ["Dinner after",     place.dinner],
          ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        {/* Worth / Skip */}
        {(place.worth || place.skip) && (
          <section className="mdp-section">
            <h2 className="mdp-section-label">Is it worth it?</h2>
            {place.worth && <p className="ddp-lead"><span>Go if</span> {place.worth}</p>}
            {place.skip && <p className="ddp-lead"><span>Skip it if</span> {place.skip}</p>}
          </section>
        )}

        {place.insider && (
          <section className="mdp-section">
            <h2 className="mdp-section-label">Insider tip</h2>
            <p className="mdp-overview">{place.insider}</p>
          </section>
        )}

        {/* Google reviews */}
        {detail && detail.reviews && detail.reviews.length > 0 && (
          <div className="ddp-reviews-section">
            <h2 className="mdp-section-label">Google reviews</h2>
            {detail.reviews.slice(0, 5).map((rev, i) => (
                <div key={i} className="ddp-review-card">
                  <div className="ddp-review-top">
                    <span className="ddp-review-author">{rev.author}</span>
                    <span className="rev-stars"><Star size={14} strokeWidth={1.5} aria-hidden /> {rev.rating} of 5</span>
                  </div>
                  <p className="ddp-review-text expanded">{rev.text}</p>
                  {rev.relativeTime && <p className="ddp-review-time">{rev.relativeTime}</p>}
                </div>
              ))}
            {detail.maps_url && (
              <a href={detail.maps_url} target="_blank" rel="noopener noreferrer" className="btn">
                More on Google
              </a>
            )}
          </div>
        )}

        {/* Score bars */}
        {place.scores && (
          <section className="mdp-section">
            <h2 className="mdp-section-label">How it scores</h2>
            <div className="scores">
            {([
              ["Must-visit",    place.scores.mustVisit],
              ["Beauty",        place.scores.b],
              ["Unique",        place.scores.u],
              ["Authenticity",  place.scores.authenticity],
              ["Significance",  place.scores.significance],
              ["View",          place.scores.view],
              ["Photo-worthy",  place.scores.photoWorth],
              ["Hidden gem",    place.scores.hidden],
              ["Calm",          place.scores.c],
              ["Safety",        place.scores.safety],
              ["Transit ease",  place.scores.access],
              ["Family",        place.scores.family],
              ["Night",         place.scores.night],
              ["Value",         place.scores.v],
              ["Memory",        place.scores.memory],
              ["Luxury",        place.scores.l],
            ] as [string, number | undefined][]).filter((x): x is [string, number] => typeof x[1] === "number").map(([k, v]) => (
              <div key={k} className="score">
                <span>{k}</span>
                <i aria-hidden><b style={{ width: `${v * 20}%` }} /></i>
                <span>{v} of 5</span>
              </div>
            ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
