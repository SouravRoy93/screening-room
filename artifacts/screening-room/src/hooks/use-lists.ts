// What the member has already put aside and already done, across all three
// catalogs, plus the one write that links the plan to the record: ticking
// something off also marks it watched or been.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDining, usePlaces } from "@/hooks/use-catalog";
import { useTracked } from "@/hooks/use-tracked";
import { hydrateDining, hydratePlaces, migrateDiningLocal, migratePlacesLocal, pushSave } from "@/lib/cloud-saves";
import type { DayItem } from "@/lib/day";
import { stampDiningFlag } from "@/lib/followups";
import type { MediaItem } from "@/types";

const API_BASE = import.meta.env.VITE_API_URL || "";
const flag = (f: string, id: number) => localStorage.getItem(`sr_dining_${f}_${id}`) === "1";
const map = (k: string): Record<string, boolean> => {
  try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch { return {}; }
};

export function useLists(userId: string | undefined) {
  const { dining } = useDining();
  const { places } = usePlaces();
  const { tracked, setStatus } = useTracked("films", userId);
  const [version, setVersion] = useState(0);
  const latest = useRef(setStatus);
  latest.current = setStatus;

  // Same order the Dining and Places pages use: push local saves up, then
  // bring the account's saves down.
  useEffect(() => {
    if (!userId || !dining.length || !places.length) return;
    void (async () => {
      await Promise.all([migrateDiningLocal(dining), migratePlacesLocal(places)]);
      await Promise.all([hydrateDining(), hydratePlaces()]);
      setVersion((v) => v + 1);
    })();
  }, [userId, dining, places]);

  const lists = useMemo(() => {
    const saved = map("pl_saved"), visited = map("pl_visited");
    const films = Object.values(tracked).sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
    return {
      wantFilms: films.filter((f) => f.status !== "watched"),
      seenFilms: films.filter((f) => f.status === "watched"),
      wantTables: dining.filter((d) => (flag("saved", d.id) || flag("booked", d.id)) && !flag("visited", d.id)),
      beenTables: dining.filter((d) => flag("visited", d.id)),
      wantPlaces: places.filter((p) => saved[p.id] && !visited[p.id]),
      beenPlaces: places.filter((p) => visited[p.id]),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracked, dining, places, version]);

  /** Says what it recorded and how to take it back, or null if nothing changed. */
  const record = useCallback(async (item: DayItem): Promise<{ what: string; undo: () => void } | null> => {
    const [, section, a, b] = (item.href || "").split("/");
    const id = Number(section === "films" ? b : a);
    if (!Number.isFinite(id) || !id) return null;

    if (section === "dining") {
      if (flag("visited", id)) return null;
      localStorage.setItem(`sr_dining_visited_${id}`, "1");
      stampDiningFlag(id, "visited", true);
      void pushSave("dining", id, item.title, { saved: flag("saved", id), booked: flag("booked", id), visited: true });
      setVersion((v) => v + 1);
      return {
        what: "Added to the tables you've been to",
        undo: () => {
          localStorage.removeItem(`sr_dining_visited_${id}`);
          stampDiningFlag(id, "visited", false);
          void pushSave("dining", id, item.title, { saved: flag("saved", id), booked: flag("booked", id), visited: false });
          setVersion((v) => v + 1);
        },
      };
    }
    if (section === "places") {
      const visited = map("pl_visited");
      if (visited[id]) return null;
      localStorage.setItem("pl_visited", JSON.stringify({ ...visited, [id]: true }));
      void pushSave("places", id, item.title, { saved: !!map("pl_saved")[id], visited: true });
      setVersion((v) => v + 1);
      return {
        what: "Added to the places you've been to",
        undo: () => {
          const { [id]: _gone, ...rest } = map("pl_visited");
          localStorage.setItem("pl_visited", JSON.stringify(rest));
          void pushSave("places", id, item.title, { saved: !!map("pl_saved")[id], visited: false });
          setVersion((v) => v + 1);
        },
      };
    }
    if (section === "films" && (a === "movie" || a === "tv")) {
      const known = tracked[`${a}:${id}`];
      // One evening finishes a film but not a series.
      const next = a === "movie" ? "watched" as const : "watching" as const;
      if (known?.status === "watched" || known?.status === next) return null;
      const media: MediaItem | null = known
        ? { ...known, tmdb_id: id, media_type: a, vote_average: null, popularity: null }
        : await fetch(`${API_BASE}/tmdb/${a}/${id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!media) return null;
      await setStatus({ ...media, tmdb_id: id, media_type: a }, next);
      return {
        what: next === "watched" ? "Added to the films you've watched" : "Added to what you're watching",
        // Setting the same status again clears it, which is right when it wasn't on a list before.
        undo: () => void latest.current({ ...media, tmdb_id: id, media_type: a }, known?.status ?? next),
      };
    }
    return null;
  }, [tracked, setStatus]);

  return { ...lists, record };
}
