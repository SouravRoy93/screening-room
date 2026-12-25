// What signed-out visitors see: one sentence about the product, and a working
// piece of it to play with. The example day uses real entries from the catalog.
import { useState } from "react";
import { Link } from "wouter";
import "./today.css";
import "./landing.css";
import { Brand } from "@/components/app-shell";
import { DaySky } from "@/components/day-sky";
import { sortDay, type DayItem } from "@/lib/day";
import { IMG_BASE } from "@/types";

const EXAMPLE: DayItem[] = [
  { id: "a", kind: "place", title: "The Frick Collection", sub: "Upper East Side", img: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Frick_Collection_New_York_cour.jpg/1920px-Frick_Collection_New_York_cour.jpg", start: 11 * 60, dur: 90 },
  { id: "b", kind: "own", title: "Call home", sub: "Your own plan", start: 14 * 60, dur: 60 },
  { id: "c", kind: "table", title: "Aquavit", sub: "Nordic, Midtown", start: 18 * 60 + 30, dur: 120 },
  { id: "d", kind: "film", title: "In the Mood for Love", sub: "Film, 2000", img: `${IMG_BASE}/8BgGbbWiLNhPtkMkN0gGTnbtvBv.jpg`, start: 21 * 60 + 15, dur: 98 },
];

export default function Landing() {
  const [items, setItems] = useState(EXAMPLE);
  const change = (id: string, patch: Partial<DayItem>) => setItems((l) => sortDay(l.map((i) => (i.id === id ? { ...i, ...patch } : i))));
  return (
    <div className="land sky-scope">
      <header className="land-top">
        <Brand />
        <Link href="/auth" className="btn">Sign in</Link>
      </header>

      <main>
        <section className="land-hero">
          <h1>Make a day worth keeping</h1>
          <p>Plan films, tables and places in one sky. Tear the ticket when you've been, and it becomes a star.</p>
          <Link href="/auth?mode=signup" className="btn btn-primary btn-lg">Create a free account</Link>
        </section>
        <DaySky
          items={items} now={null} head={<p className="land-try">Try it: swipe the tickets, then pull a stub</p>}
          onMove={(i, start) => change(i.id, { start })}
          onDone={(i) => change(i.id, { done: true })}
          onReopen={(i) => change(i.id, { done: false })}
        />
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
