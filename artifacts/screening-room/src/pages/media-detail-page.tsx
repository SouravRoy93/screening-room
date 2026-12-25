import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useParams } from "wouter";
import { PageHead } from "@/components/page-head";
import { AddToDay } from "@/components/add-to-day";
import { filmPlan } from "@/components/command-palette";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Star, Play, ChevronDown, Bell, BellOff, Bookmark, Check, Film, Tv } from "lucide-react";
import { justWatchUrl, showtimesUrl } from "@/lib/handoffs";
import { WatchButton } from "@/components/watch-button";
import { VerdictCard } from "@/components/verdict-card";
import {
  canAskNow,
  nextQuestion,
  parseAnswers,
  type Advocacy,
  type Question,
  type Verdict,
} from "@/lib/verdict";
import "@/components/handoffs.css";
import { IMG_BACKDROP, IMG_BASE, IMG_PROFILE } from "@/types";
import type { MediaItem, TrackedItem } from "@/types";
import { useAuth } from "@/hooks/use-auth";
import { useTracked } from "@/hooks/use-tracked";
import { useCatalog } from "@/hooks/use-catalog";
import { useSuggestions } from "@/hooks/use-suggestions";

const API_BASE = import.meta.env.VITE_API_URL || "";

interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

interface Trailer {
  key: string;
  name: string;
  site: string;
  type: string;
}

interface WatchProvider {
  provider_id: number;
  name: string;
  logo_path: string | null;
}

interface WatchInfo {
  link: string | null;
  stream: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

interface DetailData {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  overview: string | null;
  year: number | null;
  genres: string[];
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number | null;
  runtime: number | null;
  status: string | null;
  tagline: string | null;
  cast: CastMember[];
  trailer: Trailer | null;
  watch: WatchInfo | null;
  number_of_seasons: number | null;
  next_episode_to_air: {
    season_number: number;
    episode_number: number;
    name: string;
    air_date: string;
  } | null;
}

interface RecItem extends MediaItem {}

const STATUS_CONFIG = {
  want: { icon: Bookmark, label: "Watchlist" },
  watching: { icon: Play, label: "Watching" },
  watched: { icon: Check, label: "Watched" },
};

function RatingStars({
  current,
  onRate,
}: {
  current: number | null | undefined;
  onRate: (n: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? current ?? 0;
  return (
    <div className="mdp-rating-row">
      {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
        <button
          key={n}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(null)}
          onClick={() => onRate(n)}
          className={`mdp-star${n <= display ? " lit" : ""}`}
          aria-label={`Rate ${n} out of 10`}
        >
          <Star size={20} strokeWidth={1.5} fill={n <= display ? "currentColor" : "none"} aria-hidden />
        </button>
      ))}
      {current ? <span className="mdp-rating-val">{current} of 10</span> : null}
    </div>
  );
}

function RecCard({ item }: { item: RecItem }) {
  return (
    <Link className="mdp-rec-card" href={`/films/${item.media_type}/${item.tmdb_id}`}>
      {item.poster_path ? (
        <img src={`${IMG_BASE}${item.poster_path}`} alt="" className="mdp-rec-img" />
      ) : (
        <div className="mdp-rec-img mdp-rec-placeholder">
          {item.media_type === "tv" ? <Tv size={20} /> : <Film size={20} />}
        </div>
      )}
      <p className="mdp-rec-title">{item.title}</p>
      {item.vote_average ? (
        <p className="mdp-rec-score">{item.vote_average.toFixed(1)}</p>
      ) : null}
    </Link>
  );
}

function WhereToWatch({ watch }: { watch: WatchInfo }) {
  const [open, setOpen] = useState(false);
  const seen = new Set<number>();
  const all = [...watch.stream, ...watch.rent, ...watch.buy].filter(
    p => (seen.has(p.provider_id) ? false : (seen.add(p.provider_id), true))
  );
  if (!all.length) return null;
  return (
    <div className={`w2w${open ? " open" : ""}`}>
      <button className="w2w-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="w2w-head-left">
          <span className="w2w-label">Where to watch</span>
          <span className="w2w-count">{all.length} {all.length === 1 ? "service" : "services"}</span>
        </span>
        <ChevronDown size={18} className="w2w-chev" />
      </button>
      <div className="w2w-panel">
        <div className="w2w-grid">
          {all.map(pv => (
            <a key={pv.provider_id} href={watch.link || undefined} target="_blank" rel="noopener noreferrer"
              className="w2w-logo" title={pv.name}>
              {pv.logo_path
                ? <img src={`https://image.tmdb.org/t/p/w185${pv.logo_path}`} alt={pv.name} loading="lazy" />
                : <span className="w2w-logo-txt">{pv.name}</span>}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function MediaDetailPage() {
  const params = useParams<{ type: string; id: string }>();
  const { user } = useAuth();
  const {
    tracked, setStatus, saveRating,
    answerVerdict, rateExplicit, dismissVerdict,
  } = useTracked("films", user?.id);
  // The detail page had no catalog of its own; the suggestion sheet needs one.
  const { catalog } = useCatalog();
  const { maybeSuggest, sheet: suggestionSheet } = useSuggestions({ catalog, tracked, setStatus });

  const mediaType = params.type as "movie" | "tv";
  const tmdbId = Number(params.id);

  const [detail, setDetail] = useState<DetailData | null>(null);
  const [recs, setRecs] = useState<RecItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTrailer, setShowTrailer] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);
  const [notifyEpisodes, setNotifyEpisodes] = useState(false);
  const notesKey = `sr_notes_${mediaType}_${tmdbId}`;
  const notifyKey = `sr_notify_${tmdbId}`;
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tracked_item: TrackedItem | undefined = tracked[`${mediaType}:${tmdbId}`];
  const fakeItem: MediaItem = {
    tmdb_id: tmdbId,
    media_type: mediaType,
    title: detail?.title || "",
    year: detail?.year || null,
    genres: detail?.genres || [],
    poster_path: detail?.poster_path || null,
    vote_average: detail?.vote_average || null,
    popularity: null,
  };

  useEffect(() => {
    setLoading(true);
    setDetail(null);
    setRecs([]);
    Promise.all([
      fetch(`${API_BASE}/tmdb/${mediaType}/${tmdbId}`).then(r => r.ok ? r.json() : null),
      fetch(`${API_BASE}/tmdb/${mediaType}/${tmdbId}/recommendations`).then(r => r.ok ? r.json() : []),
    ]).then(([d, r]) => {
      setDetail(d);
      setRecs(r || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [mediaType, tmdbId]);

  useEffect(() => {
    const saved = localStorage.getItem(notesKey);
    if (saved) setNotes(saved);
    setNotifyEpisodes(localStorage.getItem(notifyKey) === "1");
  }, [notesKey, notifyKey]);

  const handleNotes = (val: string) => {
    setNotes(val);
    setNotesSaved(false);
    if (notesTimer.current) clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => {
      localStorage.setItem(notesKey, val);
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 1500);
    }, 800);
  };

  const toggleNotify = () => {
    const next = !notifyEpisodes;
    setNotifyEpisodes(next);
    localStorage.setItem(notifyKey, next ? "1" : "0");
  };

  const handleStatus = useCallback(async (status: "want" | "watching" | "watched") => {
    if (!detail) return;
    // setStatus toggles off when the same status is picked again; suggesting
    // titles because someone *un*-marked one would be backwards.
    const wasOn = tracked[`${fakeItem.media_type}:${fakeItem.tmdb_id}`]?.status === status;
    await setStatus(fakeItem, status);
    maybeSuggest(fakeItem, status, { turnedOff: wasOn });
  }, [detail, fakeItem, setStatus, tracked, maybeSuggest]);

  // Stars here mean "I'd rather just pick a number" — record that so the
  // questions stop for this title everywhere, not only on this screen.
  const handleRating = useCallback((rating: number) => {
    if (!detail) return;
    rateExplicit(fakeItem, rating);
  }, [detail, fakeItem, rateExplicit]);

  const handleAnswer = useCallback((question: Question, value: Verdict | Advocacy) => {
    if (!detail) return;
    answerVerdict(fakeItem, question, value);
  }, [detail, fakeItem, answerVerdict]);

  const handleDismissAsk = useCallback(() => {
    if (!detail) return;
    dismissVerdict(fakeItem);
  }, [detail, fakeItem, dismissVerdict]);

  // The question to show above the stars, if there is one still worth asking.
  const panelAnswers = parseAnswers(tracked_item?.answers);
  const panelAsk: Question | null = canAskNow(panelAnswers) ? nextQuestion(panelAnswers) : null;

  const backdropUrl = detail?.backdrop_path ? `${IMG_BACKDROP}${detail.backdrop_path}` : null;
  const posterUrl = detail?.poster_path ? `${IMG_BASE}${detail.poster_path}` : null;

  const runtime = detail?.runtime
    ? mediaType === "tv"
      ? `${detail.number_of_seasons ?? 1} season${(detail.number_of_seasons ?? 1) !== 1 ? "s" : ""}`
      : `${Math.floor(detail.runtime / 60)}h ${detail.runtime % 60}m`
    : null;

  return (
    <div className="mdp-root">
      <PageHead back={{ label: "Films and TV", href: "/films" }} />
      {/* ── HERO ── */}
      <div className="mdp-hero">
        {backdropUrl ? (
          <img src={backdropUrl} alt="" className="mdp-backdrop" />
        ) : posterUrl ? (
          <img src={posterUrl} alt="" className="mdp-backdrop mdp-backdrop-poster" />
        ) : (
          <div className="mdp-backdrop-placeholder" />
        )}
        <div className="mdp-hero-gradient" />

        {/* Hero content pinned to bottom */}
        <div className="mdp-hero-content">
          {posterUrl && (
            <img src={posterUrl} alt={detail?.title} className="mdp-hero-poster" />
          )}
          <div className="mdp-hero-meta">
            {loading ? (
              <div className="mdp-shimmer" style={{ width: 220, height: 36 }} />
            ) : (
              <h1 className="mdp-title">{detail?.title}</h1>
            )}
            <div className="mdp-meta-row">
              {detail?.year && <span>{detail.year}</span>}
              {runtime && <span>{runtime}</span>}
              {detail?.status && detail.status !== "Released" && (
                <span className="mdp-status-badge">{detail.status}</span>
              )}
              {detail?.vote_average && detail.vote_average > 0 && (
                <span className="mdp-vote">
                  <Star size={14} strokeWidth={1.5} aria-hidden />
                  {detail.vote_average.toFixed(1)}
                </span>
              )}
            </div>
            {!!detail?.genres?.length && (
              <p className="mdp-genres">{detail.genres.slice(0, 4).join(", ")}</p>
            )}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div className="mdp-body">

        {/* Tagline */}
        {detail?.tagline && (
          <p className="mdp-tagline">{detail.tagline}</p>
        )}

        {/* Track + Trailer row */}
        <div className="mdp-actions">
          {detail && <AddToDay item={filmPlan(fakeItem, mediaType === "movie" ? detail.runtime : 60)} />}
          <div className="mdp-status-row">
            {(["want", "watching", "watched"] as const).map(s => {
              const cfg = STATUS_CONFIG[s];
              const Icon = cfg.icon;
              const active = tracked_item?.status === s;
              return (
                <button
                  key={s}
                  className="mdp-status-btn"
                  aria-pressed={active}
                  onClick={() => handleStatus(s)}
                >
                  <Icon size={16} strokeWidth={1.5} aria-hidden />
                  {cfg.label}
                </button>
              );
            })}
          </div>

          {detail?.trailer && (
            <button
              className="btn"
              onClick={() => setShowTrailer(true)}
            >
              <Play size={16} strokeWidth={1.5} aria-hidden />
              Trailer
            </button>
          )}
        </div>

        {/* Rating (if watched). The panel is the power-user surface, so the
            stars always show — but the verdict question sits above them until
            it's been answered or waved off, writing through the same engine. */}
        {(tracked_item?.status === "watched" || tracked_item?.rating) && (
          <div className="mdp-section">
            {panelAsk && (
              <div className="vd-panel">
                <VerdictCard
                  question={panelAsk}
                  compact={false}
                  onAnswer={v => handleAnswer(panelAsk, v)}
                  onExplicit={handleRating}
                  onDismiss={handleDismissAsk}
                />
              </div>
            )}
            <h2 className="mdp-section-label">Your rating</h2>
            <RatingStars current={tracked_item?.rating} onRate={handleRating} />
          </div>
        )}

        {/* Overview */}
        {loading && !detail && (
          <div className="mdp-section">
            <div className="mdp-shimmer" style={{ width: "100%", height: 80 }} />
          </div>
        )}
        {detail?.overview && (
          <div className="mdp-section">
            <h2 className="mdp-section-label">About</h2>
            <p className="mdp-overview">{detail.overview}</p>
          </div>
        )}

        {/* Where to watch — luxury dropdown, combined providers, via JustWatch */}
        {detail?.watch && <WhereToWatch watch={detail.watch} />}

        {/* From intent to action — a plan for tonight (roadmap #10) */}
        {detail && (
          <div className="ho-row">
            {mediaType === "movie" && (
              <a className="btn" href={showtimesUrl(detail.title)} target="_blank" rel="noopener noreferrer">Find showtimes</a>
            )}
            <a className="btn" href={justWatchUrl(detail.title)} target="_blank" rel="noopener noreferrer">Where to stream</a>
          </div>
        )}

        {/* Next episode (TV) */}
        {mediaType === "tv" && detail?.next_episode_to_air && (
          <div className="mdp-next-ep">
            <div className="mdp-next-ep-left">
              <span className="mdp-next-ep-tag">Next episode</span>
              <span className="mdp-next-ep-title">
                Season {detail.next_episode_to_air.season_number}, episode {detail.next_episode_to_air.episode_number}: {detail.next_episode_to_air.name}
              </span>
              <span className="mdp-next-ep-date">{detail.next_episode_to_air.air_date}</span>
              {/* Table Watch (roadmap #8) — surfaces the episode on the hub too. */}
              <div style={{ marginTop: 8 }}>
                <WatchButton kind="show" refId={detail.tmdb_id} title={detail.title} />
              </div>
            </div>
            <button
              className="btn"
              onClick={toggleNotify}
              aria-pressed={notifyEpisodes}
            >
              {notifyEpisodes ? <Bell size={16} strokeWidth={1.5} aria-hidden /> : <BellOff size={16} strokeWidth={1.5} aria-hidden />}
              <span>{notifyEpisodes ? "Notifying" : "Notify me"}</span>
            </button>
          </div>
        )}

        {/* Cast */}
        {detail?.cast && detail.cast.length > 0 && (
          <div className="mdp-section">
            <h2 className="mdp-section-label">Cast</h2>
            <div className="mdp-cast-scroll">
              {detail.cast.slice(0, 15).map(c => (
                <div key={c.id} className="mdp-cast-card">
                  <div className="mdp-cast-avatar">
                    {c.profile_path ? (
                      <img src={`${IMG_PROFILE}${c.profile_path}`} alt={c.name} />
                    ) : (
                      <span>{c.name[0]}</span>
                    )}
                  </div>
                  <p className="mdp-cast-name">{c.name}</p>
                  <p className="mdp-cast-char">{c.character}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Notes */}
        <div className="mdp-section">
          <h2 className="mdp-section-label">
            Your notes
            {notesSaved && <small role="status">Saved</small>}
          </h2>
          <textarea
            className="mdp-notes"
            aria-label="Your notes"
            placeholder="Thoughts, quotes, who you watched with"
            value={notes}
            onChange={e => handleNotes(e.target.value)}
            rows={3}
          />
        </div>

        {/* Episode notify (TV, no next ep scheduled but currently watching) */}
        {mediaType === "tv" && !detail?.next_episode_to_air && tracked_item?.status === "watching" && (
          <div className="mdp-section">
            <button
              className="btn"
              onClick={toggleNotify}
              aria-pressed={notifyEpisodes}
            >
              {notifyEpisodes ? <Bell size={16} strokeWidth={1.5} aria-hidden /> : <BellOff size={16} strokeWidth={1.5} aria-hidden />}
              {notifyEpisodes ? "Episode notifications on" : "Get notified when new episodes air"}
            </button>
          </div>
        )}

        {/* Recommendations */}
        {recs.length > 0 && (
          <div className="mdp-section">
            <h2 className="mdp-section-label">More like this</h2>
            <div className="mdp-recs-scroll">
              {recs.slice(0, 12).map(rec => (
                <RecCard
                  key={`${rec.media_type}:${rec.tmdb_id}`}
                  item={rec}
                />
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Trailer modal */}
      <Dialog open={showTrailer} onOpenChange={setShowTrailer}>
        <DialogContent className="mdp-trailer" aria-describedby={undefined}>
          <DialogTitle className="mdp-trailer-title">{detail?.title} trailer</DialogTitle>
          {detail?.trailer && (
            <iframe
              src={`https://www.youtube.com/embed/${detail.trailer.key}?autoplay=1`}
              title={`${detail.title} trailer`}
              allow="autoplay; encrypted-media"
              allowFullScreen
              className="mdp-trailer-iframe"
            />
          )}
        </DialogContent>
      </Dialog>

      {suggestionSheet}
    </div>
  );
}
