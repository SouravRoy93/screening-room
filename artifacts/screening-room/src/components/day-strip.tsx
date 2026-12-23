// The day at a glance: one strip, one block per plan, and a lamp-coloured line
// at the present minute. Drag a block to move it, or focus it and use the
// arrow keys; press an empty stretch to plan something there.
import { useRef, useState } from "react";
import { SNAP, clampStart, clock, dayWindow, lanes, span, type DayItem } from "@/lib/day";
import { KindIcon } from "@/components/kind";

const LANE = 52;

export function DayStrip({ items, now, onMove, onOpen, onEmpty }: {
  items: DayItem[];
  /** Minutes on this day's clock, or null when the day isn't today. */
  now: number | null;
  onMove?: (id: string, start: number) => void;
  onOpen?: (item: DayItem) => void;
  onEmpty?: (start: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; from: number; moved: boolean } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; start: number } | null>(null);

  // The window and lanes stay put during a drag, so the ground doesn't shift
  // under the pointer.
  const [a, b] = dayWindow(items, now);
  const { lane, count } = lanes(items);
  const total = b - a;
  const pct = (m: number) => `${((m - a) / total) * 100}%`;
  const hours = Array.from({ length: Math.floor(total / 60) + 1 }, (_, i) => a + i * 60);
  const minutesPerPx = () => total / (track.current?.clientWidth || 1);

  function down(e: React.PointerEvent, it: DayItem) {
    if (!onMove || e.button !== 0) return;
    drag.current = { id: it.id, x: e.clientX, from: it.start, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 4) return;
    d.moved = true;
    setGhost({ id: d.id, start: clampStart(d.from + dx * minutesPerPx()) });
  }
  function up(it: DayItem) {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && ghost) onMove?.(it.id, ghost.start);
    else if (d) onOpen?.(it);
    setGhost(null);
  }
  function key(e: React.KeyboardEvent, it: DayItem) {
    const step = e.key === "ArrowRight" ? SNAP : e.key === "ArrowLeft" ? -SNAP : 0;
    if (step && onMove) { e.preventDefault(); onMove(it.id, clampStart(it.start + step)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen?.(it); }
  }

  return (
    <div className="strip">
      <div
        ref={track}
        className={`strip-track${onEmpty ? " open" : ""}`}
        style={{ height: count * LANE + 8 }}
        onClick={(e) => {
          if (e.target !== e.currentTarget || !onEmpty) return;
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          onEmpty(clampStart(Math.floor((a + x * minutesPerPx()) / 30) * 30));
        }}
      >
        {hours.slice(1, -1).map((h) => <i key={h} className="strip-hour" style={{ left: pct(h) }} />)}
        {now !== null && <span className="strip-past" style={{ width: pct(now) }} />}
        {items.map((it) => {
          const start = ghost?.id === it.id ? ghost.start : it.start;
          return (
            <button
              key={it.id}
              type="button"
              className={`strip-block${it.done ? " done" : ""}${ghost?.id === it.id ? " held" : ""}`}
              style={{ left: pct(start), width: `${(it.dur / total) * 100}%`, top: lane[it.id] * LANE + 4 }}
              aria-label={`${it.title}, ${clock(start)}, ${span(it.dur)}${it.done ? ", done" : ""}.${onMove ? " Left and right arrows move it by 15 minutes." : ""}`}
              onPointerDown={(e) => down(e, it)}
              onPointerMove={move}
              onPointerUp={() => up(it)}
              onPointerCancel={() => { drag.current = null; setGhost(null); }}
              onKeyDown={(e) => key(e, it)}
            >
              <KindIcon kind={it.kind} />
              <span>{ghost?.id === it.id ? clock(start) : it.title}</span>
            </button>
          );
        })}
        {now !== null && <span className="strip-now" style={{ left: pct(now) }} />}
      </div>
      <div className="strip-scale" aria-hidden>
        {hours.map((h, i) => (
          i % 2 === 0 && i < hours.length - 2
            ? <span key={h} className={i % 4 ? "minor" : ""} style={{ left: pct(h) }}>{clock(h).replace(":00", "")}</span>
            : null
        ))}
      </div>
    </div>
  );
}
