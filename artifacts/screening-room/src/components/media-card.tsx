import { Link } from "wouter";
import { Bookmark, Play, Check, Star } from "lucide-react";
import { VerdictCard } from "@/components/verdict-card";
import type { Advocacy, Question, Verdict } from "@/lib/verdict";
import type { MediaItem, TrackedItem } from "@/types";
import { IMG_BASE, IMG_POSTER, IMG_POSTER_LG } from "@/types";

type Status = "want" | "watching" | "watched";

/** Icon-only status row: bookmark → watchlist, play → watching, tick → done. */
const STATUS_META: Record<Status, { label: string; Icon: typeof Bookmark }> = {
  want: { label: "Watchlist", Icon: Bookmark },
  watching: { label: "Watching", Icon: Play },
  watched: { label: "Watched", Icon: Check },
};

interface Props {
  item: MediaItem;
  tracked?: TrackedItem;
  onStatus?: (item: MediaItem, status: "want" | "watching" | "watched") => void;
  compact?: boolean;
  /** Set by the page when this card should be asking its question. */
  ask?: Question | null;
  onAnswer?: (item: MediaItem, question: Question, value: Verdict | Advocacy) => void;
  onExplicit?: (item: MediaItem, rating: number) => void;
  onDismissAsk?: (item: MediaItem) => void;
}

export function MediaCard({
  item, tracked, onStatus,
  ask, onAnswer, onExplicit, onDismissAsk,
}: Props) {
  const genres = item.genres?.slice(0, 2).join(", ") || "";
  const meta = [item.media_type === "tv" ? "Series" : "Film", item.year].filter(Boolean).join(", ");
  const rated = tracked?.status === "watched" && tracked.rating != null;

  return (
    <div className="card">
      <Link className="card-link" href={`/films/${item.media_type}/${item.tmdb_id}`}>
        <div className="poster">
          {item.poster_path ? (
            <img
              src={`${IMG_BASE}${item.poster_path}`}
              srcSet={`${IMG_POSTER}${item.poster_path} 185w, ${IMG_BASE}${item.poster_path} 342w, ${IMG_POSTER_LG}${item.poster_path} 500w`}
              sizes="(max-width: 600px) 48vw, (max-width: 860px) 31vw, (max-width: 1100px) 23vw, 240px"
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="fallback" aria-hidden>{item.title}</div>
          )}
        </div>
        <div className="ptitle">{item.title}</div>
        <div className="pmeta">
          <span>{meta}</span>
          {rated ? (
            <span className="mine" aria-label={`You rated it ${Number(tracked!.rating).toFixed(1)}`}><Star size={12} fill="currentColor" aria-hidden /> {Number(tracked!.rating).toFixed(1)}</span>
          ) : item.vote_average ? (
            <span aria-label={`Rated ${item.vote_average.toFixed(1)} on TMDB`}>{item.vote_average.toFixed(1)}</span>
          ) : null}
        </div>
      </Link>

      <div className="cbody">
        {/* The question takes the body while it's being asked; the status row
            stays put underneath so the member can undo or move on. */}
        {ask && onAnswer && onExplicit && onDismissAsk ? (
          <VerdictCard
            question={ask}
            onAnswer={v => onAnswer(item, ask, v)}
            onExplicit={r => onExplicit(item, r)}
            onDismiss={() => onDismissAsk(item)}
          />
        ) : (
          genres && <div className="cgenres">{genres}</div>
        )}
        {onStatus && (
          <div className="statusrow">
            {(["want", "watching", "watched"] as const).map(s => {
              const { label, Icon } = STATUS_META[s];
              const on = tracked?.status === s;
              return (
                <button
                  key={s}
                  className={`${s}${on ? " on" : ""}`}
                  onClick={() => onStatus(item, s)}
                  title={label}
                  aria-label={`${label}: ${item.title}`}
                  aria-pressed={on}
                >
                  <Icon size={16} strokeWidth={1.5} aria-hidden />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
