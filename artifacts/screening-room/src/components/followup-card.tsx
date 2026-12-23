// The follow-up card — the maître d' checking back in. Shows at most one
// gentle question on the hub; resolves naturally when the user journals,
// rates, or answers honestly. Renders nothing when there's nothing to ask.
import { useLocation } from "wouter";
import "./followup.css";
import { useFollowUps } from "@/hooks/use-followups";

export function FollowUpCard() {
  const [, nav] = useLocation();
  const { followUp, snooze, didntGo } = useFollowUps();

  if (!followUp) return null;

  return (
    <section className="fu-card" aria-label="A quick follow-up">
      <div className="fu-body">
        <h3 className="fu-title">{followUp.title}</h3>
        <p className="fu-prompt">{followUp.prompt}</p>
        <div className="fu-actions">
          <button className="btn btn-primary" onClick={() => nav(followUp.href)}>
            {followUp.cta}
          </button>
          {followUp.altAction === "didnt-go" && (
            <button className="btn" onClick={didntGo}>I didn't go</button>
          )}
          <button className="btn" onClick={snooze}>Not now</button>
        </div>
      </div>
    </section>
  );
}
