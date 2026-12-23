// The composed evening: three acts on a single thread, each swappable, with
// the whole arc exportable as one calendar invite. Pure presentation — every
// decision was already made by lib/evening.ts.
import { Link } from "wouter";
import { CalendarPlus } from "lucide-react";
import "./evening.css";
import { AddToCalendar } from "@/components/add-to-calendar";
import { KindIcon } from "@/components/kind";
import { useAddToDay } from "@/hooks/use-add-to-day";
import { nowMinutes, todayKey, type DayKind } from "@/lib/day";
import { mapsUrl } from "@/lib/handoffs";
import type { ActKind, EveningAct, EveningPlan } from "@/lib/evening";

// The finale can be a film, a bar or a view, so the link decides, not the act.
const kindOf = (act: EveningAct): DayKind =>
  act.href.startsWith("/films/") ? "film" : act.href.startsWith("/dining/") ? "table" : "place";
const DURATION: Record<DayKind, number> = { film: 120, table: 120, place: 60, own: 60 };

/** One .ics for the whole evening, with the arc written into the notes. */
function eveningEvent(plan: EveningPlan, when: Date) {
  const lines = plan.acts.map((a) => `${a.at}, ${a.title} (${a.sub})`);
  const anchor = plan.acts.find((a) => a.kind === "table") ?? plan.acts[0];
  return {
    title: `${plan.occasion.label}, ${plan.city}`,
    start: when,
    durationMin: 240,
    description: [plan.note, "", ...lines, "", "Planned with Screening Room."].join("\n"),
    location: anchor ? `${anchor.title}, ${plan.city}` : plan.city,
  };
}

export function EveningPlanView({
  plan,
  onSwap,
  onReset,
  touched,
}: {
  plan: EveningPlan;
  onSwap: (kind: ActKind) => void;
  onReset: () => void;
  touched: boolean;
}) {
  const add = useAddToDay();
  const firstAt = plan.acts.length ? new Date(plan.acts[0].atISO) : new Date();

  function addAll() {
    add(plan.acts.map((a, i) => {
      const start = nowMinutes(new Date(a.atISO));
      const kind = kindOf(a);
      const next = plan.acts[i + 1];
      const room = next ? nowMinutes(new Date(next.atISO)) - start : Infinity;
      return { kind, title: a.title, sub: a.sub.replaceAll(" · ", ", "), href: a.href, start, dur: Math.max(15, Math.min(DURATION[kind], room)) };
    }), todayKey(firstAt));
  }

  return (
    <section aria-label={`${plan.occasion.label} in ${plan.city}`}>
      <h2 className="ev-context">{plan.context}</h2>
      <p className="quiet">{plan.note}</p>

      <ol className="ev-acts">
        {plan.acts.map((a) => {
          const kind = kindOf(a);
          return (
            <li className="ev-act" key={a.id}>
              <span className="ev-time">{a.at}</span>
              <span className={`ev-kind k-${kind}`}><KindIcon kind={kind} /></span>
              <div className="ev-body">
                <Link className="ev-title" href={a.href}>{a.title}</Link>
                <p className="ev-sub">{a.sub.replaceAll(" · ", ", ")}</p>
                <p className="ev-reason">{a.reason.replaceAll(" · ", ", ")}</p>
                <p className="ev-sub">
                  {[a.fromSaves && "From your list", a.walkMin != null && `${a.walkMin} min walk`].filter(Boolean).join(", ")}
                  {kind !== "film" && (
                    <a className="lnk" href={mapsUrl(`${a.title} ${plan.city}`)} target="_blank" rel="noreferrer noopener">Map</a>
                  )}
                </p>
              </div>
              <button className="btn ev-swap" onClick={() => onSwap(a.kind)} aria-label={`Swap ${a.title} for something else`}>Swap</button>
            </li>
          );
        })}
      </ol>

      <div className="ev-foot">
        <button className="btn btn-primary" onClick={addAll}><CalendarPlus size={16} strokeWidth={1.5} aria-hidden /> Add to my day</button>
        <AddToCalendar
          defaultWhen={firstAt}
          makeEvent={(when) => eveningEvent(plan, when)}
          label="Calendar file"
        />
        {touched && <button className="lnk ev-foot-spacer" onClick={onReset}>Undo swaps</button>}
      </div>
    </section>
  );
}
