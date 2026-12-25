// Things you could put in the day, each one a press away from being a ticket:
// what suits right now, then what you've saved. "Surprise me" picks one.
import { useRef, useState } from "react";
import { Icon } from "@/components/kind";
import { buzz } from "@/components/day-sky";
import { clock, type NewDayItem } from "@/lib/day";

export interface Pick { item: NewDayItem & { href: string }; why?: string }

export function TicketPicks({ picks, planned, timeFor, onAdd, children }: {
  picks: Pick[];
  planned: Set<string | undefined>;
  timeFor: (item: NewDayItem) => number;
  onAdd: (item: NewDayItem) => void;
  children?: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [chosen, setChosen] = useState(false);
  const rolling = useRef(false);
  const open = picks.filter((p) => !planned.has(p.item.href));

  async function surprise() {
    if (rolling.current || !open.length) return;
    rolling.current = true;
    setChosen(false);
    const win = Math.floor(Math.random() * open.length);
    const quick = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const steps = open.length > 1 ? open.length * 2 + win : win;
    for (let k = quick ? steps : 0; k <= steps; k++) {
      const { href } = open[k % open.length].item;
      setLit(href);
      const el = row.current?.querySelector<HTMLElement>(`[data-href="${CSS.escape(href)}"]`);
      if (el) row.current!.scrollLeft = el.offsetLeft - row.current!.offsetLeft - row.current!.clientWidth / 2 + el.clientWidth / 2;
      buzz(5);
      if (k === steps) el?.focus({ preventScroll: true });
      else await new Promise((r) => setTimeout(r, 60 + (k / steps) ** 3 * 260));
    }
    setChosen(true);
    rolling.current = false;
  }

  const won = chosen ? open.find((p) => p.item.href === lit) : undefined;
  return (
    <section aria-labelledby="picks">
      <div className="pk-bar">
        <h2 id="picks">Pick a ticket</h2>
        <div className="pk-tools">
          {open.length > 1 && <button className="btn" onClick={() => void surprise()}><Icon name="star" size={20} /> Surprise me</button>}
          {children}
        </div>
      </div>
      <div className="pk-row" ref={row}>
        {picks.map(({ item, why }) => {
          const on = planned.has(item.href), here = lit === item.href && !on;
          return (
            <button
              key={item.href} data-href={item.href} disabled={on}
              className={`pk kind-${item.kind}${here ? " lit" : ""}`}
              onClick={() => { setLit(null); onAdd(item); }}
              aria-label={on ? `${item.title} is in your day` : `Add ${item.title} at ${clock(timeFor(item))}`}
            >
              <span className="pk-pic">
                {item.img ? <img src={item.img} alt="" loading="lazy" /> : <Icon name={item.kind} size={72} />}
                <em>{on ? "In your day" : won && here ? "This one? Add it" : `Add at ${clock(timeFor(item)).replace(":00", "")}`}</em>
              </span>
              <strong>{item.title}</strong>
              <small>{why ?? item.sub}</small>
            </button>
          );
        })}
      </div>
      <p className="sr-only" role="status">{won && `How about ${won.item.title}?`}</p>
    </section>
  );
}
