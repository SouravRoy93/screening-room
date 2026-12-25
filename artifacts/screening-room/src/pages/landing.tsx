// What signed-out visitors see: one sentence about the product, and a working
// piece of it. The example day uses real entries from the catalog.
import { Suspense, lazy, useState } from "react";
import { Link } from "wouter";
import "./today.css";
import "./landing.css";
import { Brand } from "@/components/app-shell";
import { DayStrip } from "@/components/day-strip";
import { KindIcon } from "@/components/kind";
import { clock, sortDay, type DayItem } from "@/lib/day";

const HouseFigure = lazy(() => import("@/components/house-figure"));

const EXAMPLE: DayItem[] = [
  { id: "a", kind: "place", title: "The Frick Collection", sub: "Upper East Side", start: 11 * 60, dur: 90 },
  { id: "b", kind: "own", title: "Call home", sub: "Your own entry", start: 14 * 60, dur: 60 },
  { id: "c", kind: "table", title: "Aquavit", sub: "Nordic, Midtown", start: 18 * 60 + 30, dur: 120 },
  { id: "d", kind: "film", title: "In the Mood for Love", sub: "Film, 2000", start: 21 * 60 + 15, dur: 98 },
];

export default function Landing() {
  const [items, setItems] = useState(EXAMPLE);
  return (
    <div className="land">
      <header className="land-top">
        <Brand />
        <Link href="/auth" className="btn">Sign in</Link>
      </header>

      <main>
        <section className="land-hero">
          <div>
            <h1>Films, tables and places in one day</h1>
            <p>Plan what's next, then keep a record of everything you've seen, eaten and visited.</p>
            <Link href="/auth?mode=signup" className="btn btn-primary btn-lg">Create a free account</Link>
          </div>
          <Suspense fallback={<div className="house" />}><HouseFigure /></Suspense>
        </section>

        <section className="land-day" aria-labelledby="example">
          <h2 id="example">An example Saturday</h2>
          <p className="quiet">Drag something to a new time</p>
          <DayStrip
            items={items} now={null}
            onMove={(id, start) => setItems((l) => l.map((i) => (i.id === id ? { ...i, start } : i)))}
          />
          <ol className="land-list">
            {sortDay(items).map((i) => (
              <li key={i.id}>
                <span>{clock(i.start)}</span>
                <KindIcon kind={i.kind} size={18} />
                <strong>{i.title}</strong>
                <small>{i.sub}</small>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="foot land-foot">
        <p>
          This product uses the TMDB API but is not endorsed or certified by TMDB.
          Place data and reviews powered by Google.
        </p>
        <p className="foot-links"><Link href="/privacy" className="lnk">Privacy and terms</Link></p>
      </footer>
    </div>
  );
}
