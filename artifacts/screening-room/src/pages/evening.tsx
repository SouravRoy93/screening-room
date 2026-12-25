// "Perfect Evening" (roadmap #7) — the occasion-first planner. Ask what the
// night is for, get a composed three-act arc: somewhere to start, a table,
// and a way to end. Every act is swappable; the whole evening exports as one
// calendar invite. Composition lives in lib/evening.ts, data in
// hooks/use-evening.ts — this page is the room they're shown in.
import { Link, useSearch } from "wouter";
import "@/components/evening.css";
import { PageHead } from "@/components/page-head";
import { EveningPlanView } from "@/components/evening-plan";
import { useEvening } from "@/hooks/use-evening";
import { OCCASIONS, type OccasionId } from "@/lib/evening";

/** `/evening?for=celebration` — so the hub can point straight at an occasion. */
function occasionFromSearch(search: string): OccasionId {
  const asked = new URLSearchParams(search).get("for");
  const match = OCCASIONS.find((o) => o.id === asked);
  return match ? match.id : "date-night";
}

export default function Evening() {
  const search = useSearch();
  const {
    plan, ready, cities, city, setCity,
    occasion, setOccasion, swap, reset, touched,
  } = useEvening(occasionFromSearch(search));

  return (
    <div>
      <PageHead title="Plan an evening" back={{ label: "Today", href: "/" }} />

      <div className="page page-narrow">
        <div className="ev-occasions" role="group" aria-label="What's the evening for?">
          {OCCASIONS.map((o) => (
            <button key={o.id} className="ev-occasion" aria-pressed={o.id === occasion} onClick={() => setOccasion(o.id)}>
              <span className="ev-occasion-name">{o.label}</span>
              <span className="ev-occasion-tag">{o.tagline}</span>
            </button>
          ))}
        </div>

        {/* The city switch only earns its place once there's a second city. */}
        {cities.length > 1 && (
          <div className="seg ev-cities" role="group" aria-label="City">
            {cities.map((c) => <button key={c} aria-pressed={c === city} onClick={() => setCity(c)}>{c}</button>)}
          </div>
        )}

        {!ready && <p className="quiet" role="status">Planning the evening</p>}

        {ready && !plan && (
          <div className="empty">
            <p>We don't know enough tables and places here to plan a whole evening yet.</p>
            <Link href="/dining" className="btn">Browse dining</Link>{" "}
            <Link href="/places" className="btn">Browse places</Link>
          </div>
        )}

        {ready && plan && <EveningPlanView plan={plan} onSwap={swap} onReset={reset} touched={touched} />}
      </div>
    </div>
  );
}
