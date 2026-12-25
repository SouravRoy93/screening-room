// A month of kept plans: one star for each. Press a day to open it.
import { format } from "date-fns";
import { Icon } from "@/components/kind";
import { dateKey, keyToDate, sortDay, type DayItem } from "@/lib/day";

const STAR = "M0-7 2-2.3 7-2 3.2 1.5 4.4 6.6 0 3.8-4.4 6.6-3.2 1.5-7-2-2-2.3z";
const SPOTS = [[36, 24, 1.15], [20, 39, 0.8], [44, 43, 0.7], [28, 51, 0.55], [12, 52, 0.5], [50, 30, 0.5]];

export function MonthStars({ book, day, today, onOpen }: {
  book: Record<string, DayItem[]>; day: string; today: string; onOpen: (day: string) => void;
}) {
  const d = keyToDate(day), y = d.getFullYear(), m = d.getMonth();
  const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => dateKey(new Date(y, m, i + 1)));
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const kept = (k: string) => (book[k] ?? []).filter((i) => i.done);
  const total = days.reduce((n, k) => n + kept(k).length, 0);
  const here = sortDay(kept(day));

  return (
    <section aria-labelledby="month">
      <div className="pk-bar">
        <h2 id="month">{format(d, "MMMM")}</h2>
        <p className="mo-sum">{total ? `${total} ${total === 1 ? "star" : "stars"} so far` : "Tear a ticket and your first star lands here"}</p>
      </div>
      <div className="mo">
        <div className="mo-grid">
          {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => <span key={i} className="mo-w" aria-hidden>{w}</span>)}
          {days.map((k, i) => {
            const n = kept(k).length, plans = book[k]?.length ?? 0;
            return (
              <button
                key={k} className="mo-d" style={i ? undefined : { gridColumnStart: lead + 1 }}
                aria-current={k === day ? "date" : undefined} data-today={k === today || undefined}
                aria-label={`${format(keyToDate(k), "d MMMM")}, ${n} kept of ${plans} planned`} onClick={() => onOpen(k)}
              >
                <i>{i + 1}</i>
                <svg viewBox="0 0 60 60" aria-hidden>{SPOTS.slice(0, n).map(([x, sy, s]) => <path key={x} d={STAR} transform={`translate(${x} ${sy}) scale(${s})`} />)}</svg>
              </button>
            );
          })}
        </div>
        {here.length > 0 && (
          <ul className="mo-kept">
            {here.map((i) => <li key={i.id} className={`kind-${i.kind}`}><Icon name={i.kind} size={22} /> {i.title}</li>)}
          </ul>
        )}
      </div>
    </section>
  );
}
