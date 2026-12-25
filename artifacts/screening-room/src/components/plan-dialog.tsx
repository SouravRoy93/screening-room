// Add something of your own, or change when a plan happens.
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clock, overlaps, parseTime, span, timeValue, type DayItem } from "@/lib/day";

const LENGTHS = [30, 45, 60, 90, 120, 150, 180, 240];

export interface PlanDraft { item?: DayItem; start: number }

export function PlanDialog({ draft, items, onClose, onSave, onRemove }: {
  draft: PlanDraft | null;
  items: DayItem[];
  onClose: () => void;
  onSave: (v: { title: string; start: number; dur: number }) => void;
  onRemove: (item: DayItem) => void;
}) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [dur, setDur] = useState(60);
  const item = draft?.item;

  useEffect(() => {
    if (!draft) return;
    setTitle(draft.item?.title ?? "");
    setTime(timeValue(draft.start));
    setDur(draft.item?.dur ?? 60);
  }, [draft]);

  const start = parseTime(time);
  const clash = start === null ? undefined : items.find((i) => i.id !== item?.id && overlaps(i, { start, dur }));
  const lengths = LENGTHS.includes(dur) ? LENGTHS : [...LENGTHS, dur].sort((x, y) => x - y);
  const own = !item || item.kind === "own";

  return (
    <Dialog open={!!draft} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{item ? (own ? "Edit plan" : item.title) : "Add your own"}</DialogTitle>
          <DialogDescription className={own ? "sr-only" : ""}>{own ? "Name it and set a time." : item?.sub || "Change the time."}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (start === null || !title.trim()) return;
            onSave({ title: title.trim(), start, dur });
          }}
        >
          {own && (
            <label className="fld">
              <span>What</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required autoFocus placeholder="Gym, call with Sam, errands" />
            </label>
          )}
          <div className="fld-row">
            <label className="fld">
              <span>Starts</span>
              <input type="time" value={time} step={900} required onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="fld">
              <span>Lasts</span>
              <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
                {lengths.map((l) => <option key={l} value={l}>{span(l)}</option>)}
              </select>
            </label>
          </div>
          <p className="fld-note" role="status">{clash ? `Overlaps ${clash.title} at ${clock(clash.start)}` : ""}</p>
          <div className="dlg-foot">
            {item && <button type="button" className="btn dlg-remove" onClick={() => onRemove(item)}>Remove</button>}
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{item ? "Save" : "Add"}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
