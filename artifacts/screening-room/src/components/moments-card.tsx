// The hub's moments card — what Table Watch has to say today. Renders nothing
// when there's nothing worth saying, which is most days and entirely the point.
import { useLocation } from "wouter";
import { Bell, Clapperboard, Sun, type LucideIcon } from "lucide-react";
import "./watch.css";
import { useWatch } from "@/hooks/use-watch";
import type { Moment, MomentKind } from "@/lib/watch";

const ICON: Record<MomentKind, LucideIcon> = { release: Bell, weather: Sun, episode: Clapperboard };

export function MomentRow({
  moment,
  onDismiss,
}: {
  moment: Moment;
  onDismiss: (m: Moment) => void;
}) {
  const [, nav] = useLocation();
  const Icon = ICON[moment.kind];

  return (
    <div className="wt-moment">
      <Icon size={18} strokeWidth={1.5} className="wt-icon" aria-hidden />

      <div className="wt-body">
        <span className={`wt-when${moment.urgency === "now" ? " now" : ""}`}>{moment.when}</span>
        <button className="wt-title" onClick={() => nav(moment.href)}>
          {moment.title}
        </button>
        <div className="wt-sub">{moment.sub}</div>
        <p className="wt-line">{moment.line}</p>

        <div className="wt-actions">
          {moment.action && (
            moment.action.external ? (
              <a className="btn" href={moment.action.href} target="_blank" rel="noreferrer noopener">
                {moment.action.label}
              </a>
            ) : (
              <button className="btn" onClick={() => nav(moment.action!.href)}>
                {moment.action.label}
              </button>
            )
          )}
          <button
            className="btn"
            onClick={() => onDismiss(moment)}
            aria-label={`Dismiss: ${moment.title}`}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

export function MomentsCard() {
  const [, nav] = useLocation();
  const { live, watches, dismiss } = useWatch();

  // Nothing live and nothing watched — the card has no business existing.
  if (!live.length) return null;

  return (
    <section className="wt-card" aria-label="What's worth knowing today">
      <div className="wt-head">
        <h2 className="h2">Worth knowing</h2>
        {watches.length > 0 && (
          <button className="lnk" onClick={() => nav("/watch")}>
            All {watches.length} watches
          </button>
        )}
      </div>
      {live.map((m) => (
        <MomentRow key={m.id} moment={m} onDismiss={dismiss} />
      ))}
    </section>
  );
}
