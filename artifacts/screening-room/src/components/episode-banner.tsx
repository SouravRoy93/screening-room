import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { IMG_BASE } from "@/types";

interface EpisodeAlert {
  tmdb_id: number;
  title: string;
  season_number: number;
  episode_number: number;
  episode_name: string;
  air_date: string;
  poster_path: string | null;
}

interface Props {
  alerts: EpisodeAlert[];
}

export function EpisodeBanner({ alerts }: Props) {
  const [visible, setVisible] = useState(false);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (alerts.length > 0) setVisible(true);
  }, [alerts]);

  if (!visible || alerts.length === 0) return null;

  const a = alerts[idx];

  return (
    <div className="ep" role="status">
      {a.poster_path && <img src={`${IMG_BASE}${a.poster_path}`} alt="" />}
      <div className="ep-body">
        <p className="ep-title">{a.title}</p>
        <p>New episode: season {a.season_number}, episode {a.episode_number}</p>
        <p>{[a.episode_name, a.air_date].filter(Boolean).join(", ")}</p>
        {alerts.length > 1 && (
          <button className="lnk" onClick={() => setIdx((idx + 1) % alerts.length)}>Next ({idx + 1} of {alerts.length})</button>
        )}
      </div>
      <button className="icon-btn" aria-label="Dismiss" onClick={() => setVisible(false)}><X size={18} strokeWidth={1.5} aria-hidden /></button>
    </div>
  );
}
