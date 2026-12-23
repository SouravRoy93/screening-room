import { Link } from "wouter";
import { useNearbyDining } from "@/hooks/use-nearby-dining";
import type { PlaceItem } from "@/types";

const priceStr = (p: number) => "$".repeat(Math.max(1, Math.min(4, p)));

/**
 * "Where to eat nearby" — the cross-vertical pairing shelf. Renders only once
 * the user has signalled interest in a place (Want to go / Been there).
 */
export function NearbyDining({
  place,
  userId,
  enabled,
}: {
  place: PlaceItem;
  userId: string | undefined;
  enabled: boolean;
}) {
  const result = useNearbyDining(place, userId, enabled);

  if (!enabled || result.source === "none") return null;

  const headerNote =
    result.source === "curated"
      ? "Close by, and in line with your taste"
      : "From Google, close by";

  return (
    <section className="nd-section" aria-label="Where to eat nearby">
      <h2 className="mdp-section-label">Eat nearby</h2>
      <p className="quiet nd-note">{headerNote}</p>

      {result.loading && (
        <div className="nd-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="nd-card nd-skel" />
          ))}
        </div>
      )}

      {/* Curated NYC recommendations */}
      {result.source === "curated" && !result.loading && result.recs.length > 0 && (
        <div className="nd-grid">
          {result.recs.map((r) => (
            <Link key={r.item.id} className="nd-card" href={`/dining/${r.item.id}`}>
              <span className="nd-name">{r.item.name}</span>
              <span className="nd-meta">
                {[r.item.cuisine, priceStr(r.item.price), r.item.recognition?.replace(/·.*/, "").trim(), r.isFavorite && "on your list"].filter(Boolean).join(", ")}
              </span>
              <span className="nd-reason">{r.reason.replaceAll(" · ", ", ")}</span>
            </Link>
          ))}
        </div>
      )}

      {result.source === "curated" && !result.loading && result.recs.length === 0 && (
        <p className="nd-empty">No tables we know within a short walk.</p>
      )}

      {/* Live fallback (LA / Chicago / elsewhere) */}
      {result.source === "live" && !result.loading && result.live.length > 0 && (
        <div className="nd-grid">
          {result.live.map((r, i) => (
            <a
              key={i}
              className="nd-card"
              href={r.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.name)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="nd-name">{r.name}</span>
              <span className="nd-meta">{[r.cuisine || "Restaurant", r.rating].filter(Boolean).join(", ")}</span>
              <span className="nd-reason">{r.reason.replaceAll(" · ", ", ")}</span>
            </a>
          ))}
        </div>
      )}

      {result.source === "live" && !result.loading && result.live.length === 0 && (
        <p className="nd-empty">Nothing found close by.</p>
      )}
    </section>
  );
}
