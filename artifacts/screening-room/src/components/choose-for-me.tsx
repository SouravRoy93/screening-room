// One press, one confident pick, with a truthful reason. "Another, please" excludes what you've
// seen and asks again — deterministic, never random. Luxury is editing.
import { useRef, useState } from "react";
import { useLocation } from "wouter";
import "./choose-for-me.css";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Choice } from "@/lib/choose";

export function ChooseForMe({ pick, verb = "Take me there", noun = "idea" }: {
  /** Compute the best remaining choice given what's already been offered. */
  pick: (exclude: Set<string>) => Choice | null;
  /** CTA verb, e.g. "Take me there" / "Watch this one". */
  verb?: string;
  /** For the exhausted state: "idea" / "table" / "place" / "title". */
  noun?: string;
}) {
  const [, nav] = useLocation();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const excludeRef = useRef(new Set<string>());

  function start() {
    excludeRef.current.clear();
    setChoice(pick(excludeRef.current));
    setOpen(true);
  }
  function another() {
    if (choice) excludeRef.current.add(choice.id);
    setChoice(pick(excludeRef.current));
  }
  function close() { setOpen(false); }

  return (
    <>
      <button className="btn cfm-open" onClick={start}>Choose for me</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="cfm-title">{choice ? choice.title : `That's every ${noun} on the shortlist`}</DialogTitle>
            <DialogDescription>{choice ? choice.sub.replaceAll(" · ", ", ") : "Loosen a filter for more, or go back to the first one."}</DialogDescription>
          </DialogHeader>
          {choice && <p className="cfm-reason">{choice.reason.replaceAll(" · ", ", ")}</p>}
          <div className="cfm-actions">
            {choice ? (
              <>
                <button className="btn btn-primary" onClick={() => { close(); nav(choice.href); }}>{verb}</button>
                <button className="btn" onClick={another}>Another</button>
              </>
            ) : (
              <button className="btn" onClick={start}>Start again</button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
