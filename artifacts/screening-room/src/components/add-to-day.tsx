// "Add to my day": the button that turns something you like into a plan.
import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { suggestFor, useAddToDay } from "@/hooks/use-add-to-day";
import { useDayBook } from "@/lib/day-store";
import { clock, dateKey, overlaps, parseTime, timeValue, todayKey, type NewDayItem } from "@/lib/day";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function AddToDay({ item, label = "Add to my day" }: { item: NewDayItem; label?: string }) {
  const { user } = useAuth();
  const book = useDayBook(user?.id);
  const add = useAddToDay();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(() => todayKey(new Date()));
  const [time, setTime] = useState("");

  if (!user) return null;

  function onOpen(next: boolean) {
    if (next) {
      const d = todayKey(new Date());
      setDay(d);
      setTime(timeValue(suggestFor(user!.id, d, item)));
    }
    setOpen(next);
  }

  const start = parseTime(time);
  const clash = start === null ? undefined : (book[day] ?? []).find((i) => overlaps(i, { start, dur: item.dur }));

  return (
    <Popover open={open} onOpenChange={onOpen}>
      <PopoverTrigger className="btn btn-primary">
        <CalendarPlus size={16} strokeWidth={1.5} aria-hidden /> {label}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (start === null) return;
            add({ ...item, start }, day);
            setOpen(false);
          }}
        >
          <label className="fld">
            <span>Day</span>
            <input
              type="date" value={day} min={dateKey(new Date())} required
              onChange={(e) => { setDay(e.target.value); if (e.target.value) setTime(timeValue(suggestFor(user.id, e.target.value, item))); }}
            />
          </label>
          <label className="fld">
            <span>Starts</span>
            <input type="time" value={time} step={900} required onChange={(e) => setTime(e.target.value)} />
          </label>
          <p className="fld-note" role="status">
            {clash ? `Overlaps ${clash.title} at ${clock(clash.start)}` : start !== null ? `Until ${clock(start + item.dur)}` : ""}
          </p>
          <button type="submit" className="btn btn-primary w-full">Add</button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
