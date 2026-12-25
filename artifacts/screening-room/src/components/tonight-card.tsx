// Suggestions for right now: a time- and weather-aware trio composed by
// lib/tonight.ts, each one press away from the plan.
import { Link } from "wouter";
import { CalendarPlus, Check } from "lucide-react";
import "./tonight.css";
import { KindIcon } from "@/components/kind";
import { useTonight } from "@/hooks/use-tonight";
import type { DayKind, NewDayItem } from "@/lib/day";
import type { TonightPick } from "@/lib/tonight";

const KIND: Record<TonightPick["kind"], DayKind> = { place: "place", dining: "table", film: "film" };
const LENGTH: Record<DayKind, number> = { place: 90, table: 120, film: 120, own: 60 };

export function TonightCard({ onAdd, planned }: {
  onAdd: (items: NewDayItem | NewDayItem[]) => void;
  planned: Set<string | undefined>;
}) {
  const { plan, ready } = useTonight();
  if (!ready || !plan || plan.picks.length === 0) return null;

  const rows = plan.picks.map((p) => {
    const kind = KIND[p.kind];
    return { reason: p.reason, item: { kind, title: p.title, sub: p.sub.replaceAll(" · ", ", "), href: p.href, dur: LENGTH[kind] } satisfies NewDayItem };
  });
  const left = rows.filter((r) => !planned.has(r.item.href));

  return (
    <section>
      <div className="tn-head">
        <div>
          <h2 className="h2">Suggested for {plan.eyebrow.replace(/^This /, "this ").replace(/^Tonight/, "tonight")}</h2>
          <p className="quiet">{plan.context.replace(" · ", ", ")}</p>
        </div>
        {left.length > 1 && <button className="btn" onClick={() => onAdd(left.map((r) => r.item))}>Add all {left.length}</button>}
      </div>
      <ul className="tn-picks">
        {rows.map(({ item, reason }) => {
          const on = planned.has(item.href);
          return (
            <li key={item.href}>
              <KindIcon kind={item.kind} size={18} />
              <div>
                <Link href={item.href}>{item.title}</Link>
                <span>{item.sub}</span>
                <p>{reason.replaceAll(" · ", ", ")}</p>
              </div>
              <button className="btn" disabled={on} onClick={() => onAdd(item)} aria-label={on ? `${item.title} is in the plan` : `Add ${item.title} to today`}>
                {on ? <Check size={16} strokeWidth={1.5} aria-hidden /> : <CalendarPlus size={16} strokeWidth={1.5} aria-hidden />} {on ? "Added" : "Add"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
