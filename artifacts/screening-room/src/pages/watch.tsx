// Table Watch (roadmap #8) — everything the member has asked to be told about,
// and what each watch is currently waiting on. Moments live on the hub; this
// page is where you see the whole standing order and change your mind.
import { Link } from "wouter";
import "@/components/watch.css";
import { PageHead } from "@/components/page-head";
import { MomentRow } from "@/components/moments-card";
import { useWatch } from "@/hooks/use-watch";
import type { WatchKind } from "@/lib/watch";

const GROUPS: { kind: WatchKind; title: string }[] = [
  { kind: "table", title: "Tables" },
  { kind: "place", title: "Places" },
  { kind: "show", title: "Series" },
];

export default function WatchPage() {
  const { watches, moments, loading, remove, update, dismiss } = useWatch();

  return (
    <div>
      <PageHead title="Table Watch" />

      <div className="page page-narrow">
        <p className="wt-page-intro">
          You hear from us on Today when a booking window opens, the weather suits a place, or an episode airs.
        </p>

        {loading && <p className="quiet" role="status">Loading</p>}

        {!loading && moments.length > 0 && (
          <section>
            <h2 className="dc-mine-head">Worth acting on now</h2>
            {moments.map((m) => <MomentRow key={m.id} moment={m} onDismiss={dismiss} />)}
          </section>
        )}

        {!loading && watches.length === 0 && (
          <div className="empty">
            <p>You aren't watching anything yet. Open a table, a place or a series and choose Watch.</p>
            <Link href="/dining" className="btn">Browse dining</Link>
          </div>
        )}

        {!loading && GROUPS.map((g) => {
          const mine = watches.filter((w) => w.kind === g.kind);
          if (!mine.length) return null;
          return (
            <section key={g.kind}>
              <h2 className="dc-mine-head">{g.title}</h2>
              {mine.map((w) => {
                const m = moments.find((x) => x.watchId === w.id);
                const paused = w.active === false;
                return (
                  <div className="wt-row" key={w.id}>
                    <div>
                      <h3 className="wt-row-title">{w.title}</h3>
                      <p>{[w.subtitle?.replaceAll(" · ", ", "), w.target_date && `for ${w.target_date}`].filter(Boolean).join(", ")}</p>
                      <p className={m && !paused ? "wt-row-next" : ""}>{paused ? "Paused" : m ? m.line : "Nothing yet"}</p>
                    </div>
                    <div className="wt-row-actions">
                      <button className="btn" onClick={() => void update(w.id, { active: paused })}>{paused ? "Resume" : "Pause"}</button>
                      <button className="btn" onClick={() => void remove(w.id)}>Stop watching</button>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
