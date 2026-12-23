import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  BULK_WINDOW_MS,
  isBulkMarking,
  nextQuestion,
  parseAnswers,
  shouldPromptOnWatched,
  type Advocacy,
  type Question,
  type Verdict,
} from "@/lib/verdict";
import { PageHead } from "@/components/page-head";
import { MediaCard } from "@/components/media-card";
import { EpisodeBanner } from "@/components/episode-banner";
import { RatingsBarChart, WatchedOverTimeChart } from "@/components/ratings-chart";
import { chooseFilm } from "@/lib/choose";
import { ChooseForMe } from "@/components/choose-for-me";
import { useSuggestions } from "@/hooks/use-suggestions";
import { useCatalog } from "@/hooks/use-catalog";
import { useTracked } from "@/hooks/use-tracked";
import { useAuth } from "@/hooks/use-auth";
import type { MediaItem, TrackedItem } from "@/types";

const API_BASE = import.meta.env.VITE_API_URL || "";
type Tab = "discover" | "library" | "stats";

interface EpisodeAlert {
  tmdb_id: number;
  title: string;
  season_number: number;
  episode_number: number;
  episode_name: string;
  air_date: string;
  poster_path: string | null;
}

const GENRES_MOVIE: Record<number, string> = {28:"Action",12:"Adventure",16:"Animation",35:"Comedy",80:"Crime",99:"Documentary",18:"Drama",10751:"Family",14:"Fantasy",36:"History",27:"Horror",10402:"Music",9648:"Mystery",10749:"Romance",878:"Sci-Fi",53:"Thriller",10752:"War",37:"Western"};
const GENRES_TV: Record<number, string> = {10759:"Action & Adventure",16:"Animation",35:"Comedy",80:"Crime",99:"Documentary",18:"Drama",10751:"Family",10762:"Kids",9648:"Mystery",10765:"Sci-Fi & Fantasy",37:"Western"};
const ALL_GENRES = [...new Set([...Object.values(GENRES_MOVIE), ...Object.values(GENRES_TV)])].sort();

function GenreBars({ items }: { items: TrackedItem[] }) {
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    items.forEach(t => (t.genres || []).forEach(g => { m[g] = (m[g] || 0) + 1; }));
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [items]);

  if (!counts.length) return null;
  const max = counts[0][1];

  return (
    <>
      <div className="bars-head">Genres</div>
      <div className="bars">
        {counts.map(([genre, count]) => (
          <div key={genre} className="bar">
            <span className="bl">{genre}</span>
            <div className="bf-wrap">
              <div className="bf" style={{ width: `${(count / max) * 100}%` }} />
            </div>
            <span className="bc">{count}</span>
          </div>
        ))}
      </div>
    </>
  );
}

export default function Films() {
  const { user } = useAuth();
  const { catalog, loading } = useCatalog();
  const {
    tracked, setStatus, saveRating,
    answerVerdict, rateExplicit, dismissVerdict,
  } = useTracked("films", user?.id);
  const { maybeSuggest, sheet: suggestionSheet } = useSuggestions({ catalog, tracked, setStatus });

  // ── The watched prompt (Entertainment plan, phase A) ──────────────────────
  // Which card is currently asking, and the session guards that keep a
  // backfill from turning into an interrogation.
  const [asking, setAsking] = useState<string | null>(null);
  const markTimesRef = useRef<number[]>([]);
  const [bulkSuppressed, setBulkSuppressed] = useState(false);

  const keyOfItem = (i: MediaItem) => `${i.media_type}:${i.tmdb_id}`;

  const handleStatus = useCallback(
    async (item: MediaItem, status: "want" | "watching" | "watched") => {
      const key = keyOfItem(item);
      const wasOn = tracked[key]?.status === status;

      // Status first, always — the rating is a bonus, never a gate.
      await setStatus(item, status);

      // Toggling watched off, or setting anything else, closes any question.
        if (status !== "watched" || wasOn) {
        setAsking(prev => (prev === key ? null : prev));
        // "Want" is a moment worth building on; un-marking never is.
        maybeSuggest(item, status, { turnedOff: wasOn, bulkSuppressed });
        return;
      }

      const now = Date.now();
      markTimesRef.current = [...markTimesRef.current.filter(t => now - t <= BULK_WINDOW_MS), now];

      const bulk = isBulkMarking(markTimesRef.current, now);
      if (bulk && !bulkSuppressed) setBulkSuppressed(true);

      const ask = shouldPromptOnWatched({
        answers: parseAnswers(tracked[key]?.answers),
        recentMarks: markTimesRef.current,
        sessionSuppressed: bulkSuppressed || bulk,
      });
      setAsking(ask ? key : null);
      // Only ever one interruption: the sheet stands down if we're asking.
      maybeSuggest(item, status, { questionOpen: ask, bulkSuppressed: bulkSuppressed || bulk });
    },
    [tracked, setStatus, bulkSuppressed, maybeSuggest],
  );

  const handleAnswer = useCallback(
    async (item: MediaItem, question: Question, value: Verdict | Advocacy) => {
      await answerVerdict(item, question, value);
      setAsking(null);
    },
    [answerVerdict],
  );

  const handleExplicit = useCallback(
    async (item: MediaItem, rating: number) => {
      await rateExplicit(item, rating);
      setAsking(null);
    },
    [rateExplicit],
  );

  const handleDismissAsk = useCallback(
    async (item: MediaItem) => {
      await dismissVerdict(item);
      setAsking(null);
    },
    [dismissVerdict],
  );

  /** The question this card should show, if it's the one being asked. */
  const askFor = useCallback(
    (item: MediaItem): Question | null => {
      const key = keyOfItem(item);
      if (asking !== key) return null;
      return nextQuestion(parseAnswers(tracked[key]?.answers));
    },
    [asking, tracked],
  );

  const [tab, setTab] = useState<Tab>("discover");
  const [libStatus, setLibStatus] = useState<"want" | "watching" | "watched">("watched");
  const [q, setQ] = useState("");
  const [searchResults, setSearchResults] = useState<MediaItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [typeFilter, setTypeFilter] = useState<"all" | "movie" | "tv">("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [alerts, setAlerts] = useState<EpisodeAlert[]>([]);

  // ── Taste onboarding (P1-9): pick favourite genres once, Discover reorders ──
  const [tasteGenres, setTasteGenres] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("sr_taste_genres") || "[]"); } catch { return []; }
  });
  const [showTaste, setShowTaste] = useState(
    () => !localStorage.getItem("sr_taste_genres") && !localStorage.getItem("sr_taste_skipped"),
  );
  const [tastePick, setTastePick] = useState<Set<string>>(new Set());

  const saveTaste = (genres: string[]) => {
    localStorage.setItem("sr_taste_genres", JSON.stringify(genres));
    setTasteGenres(genres);
    setShowTaste(false);
  };
  const skipTaste = () => {
    localStorage.setItem("sr_taste_skipped", "1");
    setShowTaste(false);
  };

  useEffect(() => {
    const watchingIds = Object.values(tracked)
      .filter(t => t.status === "watching" && t.media_type === "tv")
      .map(t => Number(t.tmdb_id));
    if (!watchingIds.length) return;
    fetch(`${API_BASE}/notifications/episodes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdb_ids: watchingIds }),
    }).then(r => r.ok ? r.json() : []).then(setAlerts).catch(() => {});
  }, [tracked]);

  const performSearch = useCallback(async (query: string) => {
    if (!query.trim()) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const type = typeFilter !== "all" ? `&type=${typeFilter}` : "";
      const r = await fetch(`${API_BASE}/tmdb/search?query=${encodeURIComponent(query)}${type}`);
      if (r.ok) setSearchResults(await r.json());
    } catch { setSearchResults([]); }
    setSearching(false);
  }, [typeFilter]);

  useEffect(() => {
    const t = setTimeout(() => performSearch(q), 400);
    return () => clearTimeout(t);
  }, [q, performSearch]);

  const displayItems = useMemo(() => {
    if (q.trim()) return searchResults;
    let items = catalog;
    if (typeFilter !== "all") items = items.filter(i => i.media_type === typeFilter);
    if (genreFilter !== "all") items = items.filter(i => (i.genres || []).includes(genreFilter));
    // Personalise: boost titles matching the user's favourite genres while
    // keeping popularity as the base signal (catalog arrives popularity-sorted).
    if (tasteGenres.length && genreFilter === "all") {
      const fav = new Set(tasteGenres);
      const score = (i: MediaItem) => {
        const matches = (i.genres || []).reduce((n, g) => n + (fav.has(g) ? 1 : 0), 0);
        return (i.popularity ?? 0) * (1 + 0.6 * matches);
      };
      items = [...items].sort((a, b) => score(b) - score(a));
    }
    return items;
  }, [q, searchResults, catalog, typeFilter, genreFilter, tasteGenres]);

  // Render the grid in windows so first paint stays light and it scales to a
  // very large catalog. Show 60, auto-append on scroll via an IntersectionObserver.
  const [visible, setVisible] = useState(60);
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setVisible(60); }, [q, typeFilter, genreFilter]);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) setVisible(v => v + 60); }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [displayItems.length, visible]);

  const libraryItems = useMemo(() => Object.values(tracked).filter(t => t.status === libStatus), [tracked, libStatus]);
  const allWatched = useMemo(() => Object.values(tracked).filter(t => t.status === "watched"), [tracked]);
  const allRated = useMemo(() => Object.values(tracked).filter(t => t.rating), [tracked]);

  const stats = useMemo(() => ({
    total: Object.keys(tracked).length,
    watched: Object.values(tracked).filter(t => t.status === "watched").length,
    watching: Object.values(tracked).filter(t => t.status === "watching").length,
    want: Object.values(tracked).filter(t => t.status === "want").length,
    avgRating: (() => {
      const rated = Object.values(tracked).filter(t => t.rating);
      return rated.length ? (rated.reduce((s, t) => s + (t.rating ?? 0), 0) / rated.length).toFixed(1) : "—";
    })(),
  }), [tracked]);

  const trackedFor = (item: MediaItem) => tracked[`${item.media_type}:${item.tmdb_id}`];
  const trackedForLib = (item: TrackedItem) => tracked[`${item.media_type}:${item.tmdb_id}`];
  const toMedia = (t: TrackedItem): MediaItem => ({
    tmdb_id: Number(t.tmdb_id), media_type: t.media_type as "movie" | "tv",
    title: t.title, year: t.year, genres: t.genres || [],
    poster_path: t.poster_path, vote_average: null, popularity: null,
  });

  return (
    <div className="films">
      <EpisodeBanner alerts={alerts} />

      <PageHead title="Films and TV">
        <div className="tabs">
          <button aria-pressed={tab === "discover"} onClick={() => setTab("discover")}>Discover</button>
          <button aria-pressed={tab === "library"} onClick={() => setTab("library")}>Library</button>
          <button aria-pressed={tab === "stats"} onClick={() => setTab("stats")}>Stats</button>
        </div>
      </PageHead>

      {/* DISCOVER */}
      {tab === "discover" && (
        <>
          {showTaste && !loading && (
            <section className="taste" aria-labelledby="taste-h">
              <h2 id="taste-h" className="h2">What do you like watching?</h2>
              <p className="quiet">Pick a few and they come up first. Search and filters still cover everything.</p>
              <div className="chips">
                {ALL_GENRES.map(g => (
                  <button
                    key={g}
                    className="chip"
                    onClick={() => setTastePick(prev => { const n = new Set(prev); if (n.has(g)) n.delete(g); else n.add(g); return n; })}
                    aria-pressed={tastePick.has(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <div className="taste-foot">
                <button className="btn btn-primary" onClick={() => saveTaste([...tastePick])} disabled={tastePick.size === 0}>Save</button>
                <button className="btn" onClick={skipTaste}>Skip</button>
              </div>
            </section>
          )}

          <div className="controls">
            <input
              type="search"
              aria-label="Search films and TV"
              placeholder="Search films and TV"
              value={q}
              onChange={e => setQ(e.target.value)}
            />
            <div className="seg">
              {(["all", "movie", "tv"] as const).map(t => (
                <button key={t} aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>
                  {t === "all" ? "All" : t === "movie" ? "Films" : "TV"}
                </button>
              ))}
            </div>
            <select aria-label="Genre" value={genreFilter} onChange={e => setGenreFilter(e.target.value)}>
              <option value="all">All genres</option>
              {ALL_GENRES.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
            {!q.trim() && displayItems.length > 0 && (
              <ChooseForMe
                noun="title"
                verb="See this one"
                pick={ex => chooseFilm({
                  candidates: displayItems,
                  watchlist: Object.values(tracked)
                    .filter(t => t.status === "want")
                    .map(t => ({ tmdb_id: t.tmdb_id, media_type: t.media_type, title: t.title, year: t.year, status: t.status })),
                  tasteGenres,
                  now: new Date(),
                  exclude: ex,
                })}
              />
            )}
            <span className="count">{displayItems.length > 0 ? `${displayItems.length.toLocaleString("en-US")} titles` : ""}</span>
          </div>

          {loading && !q && (
            <div className="media-grid">
              {Array.from({ length: 20 }).map((_, i) => (
                <div key={i} className="sk sk-poster" />
              ))}
            </div>
          )}

          {searching && <div className="empty">Searching</div>}

          {!searching && displayItems.length > 0 && (
            <>
              <div className="media-grid">
                {displayItems.slice(0, visible).map(item => (
                  <MediaCard
                    key={`${item.media_type}:${item.tmdb_id}`}
                    item={item}
                    tracked={trackedFor(item)}
                    onStatus={handleStatus}
                    ask={askFor(item)}
                    onAnswer={handleAnswer}
                    onExplicit={handleExplicit}
                    onDismissAsk={handleDismissAsk}
                  />
                ))}
              </div>
              {visible < displayItems.length && <div ref={sentinelRef} style={{ height: 1 }} aria-hidden="true" />}
            </>
          )}

          {!searching && q && displayItems.length === 0 && (
            <div className="empty">Nothing found for “{q}”</div>
          )}
        </>
      )}

      {/* LIBRARY */}
      {tab === "library" && (
        <>
          <div className="tabs lib-tabs">
            {(["watched", "watching", "want"] as const).map(s => {
              const count = Object.values(tracked).filter(t => t.status === s).length;
              const labels = { watched: "Watched", watching: "Watching", want: "Watchlist" };
              return (
                <button
                  key={s}
                  aria-pressed={libStatus === s}
                  onClick={() => setLibStatus(s)}
                >
                  {labels[s]} {count > 0 && <small>{count}</small>}
                </button>
              );
            })}
          </div>

          {libraryItems.length === 0 ? (
            <div className="empty">
              <p>{{ watched: "Mark something watched and it shows up here.", watching: "Start a series and it shows up here.", want: "Save a film for later and it shows up here." }[libStatus]}</p>
              <button className="btn" onClick={() => setTab("discover")}>Browse films</button>
            </div>
          ) : (
            <div className="media-grid">
              {libraryItems.map(t => (
                <MediaCard
                  key={`${t.media_type}:${t.tmdb_id}`}
                  item={toMedia(t)}
                  tracked={trackedForLib(t)}
                  onStatus={handleStatus}
                  ask={askFor(toMedia(t))}
                  onAnswer={handleAnswer}
                  onExplicit={handleExplicit}
                  onDismissAsk={handleDismissAsk}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* STATS */}
      {tab === "stats" && (
        <>
          <div className="stats-grid">
            {[
              { label: "Total tracked", value: stats.total },
              { label: "Watched", value: stats.watched },
              { label: "Watching", value: stats.watching },
              { label: "Watchlist", value: stats.want },
              { label: "Avg rating", value: stats.avgRating },
            ].map(s => (
              <div key={s.label} className="stat-card">
                <div className="sl">{s.label}</div>
                <div className="sv">{s.value}</div>
              </div>
            ))}
          </div>

          {allWatched.length > 0 ? (
            <>
              <GenreBars items={allWatched} />
              {allRated.length >= 3 && (
                <div className="stats-charts">
                  <div className="chart-card">
                    <div className="sl">Your ratings</div>
                    <RatingsBarChart items={allRated} />
                  </div>
                  <div className="chart-card">
                    <div className="sl">Watched over time</div>
                    <WatchedOverTimeChart items={allWatched} />
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="empty">Mark a few films watched to see your stats.</div>
          )}
        </>
      )}

      {suggestionSheet}
    </div>
  );
}
