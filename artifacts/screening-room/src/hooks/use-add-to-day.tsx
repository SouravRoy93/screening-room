// Adding something to a day, from anywhere in the app: pick a time that fits,
// save it, and say what happened with a way to go look or take it back.
import { useCallback } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { addItem, getDay, removeItem } from "@/lib/day-store";
import { clock, keyToDate, nowMinutes, suggestStart, todayKey, type NewDayItem } from "@/lib/day";

export function dayName(key: string): string {
  return key === todayKey(new Date()) ? "today" : format(keyToDate(key), "EEEE d MMMM");
}

export function suggestFor(userId: string, day: string, item: Pick<NewDayItem, "kind" | "dur">): number {
  const now = new Date();
  return suggestStart(getDay(userId, day), item.kind, item.dur, day === todayKey(now) ? nowMinutes(now) : null);
}

export function useAddToDay() {
  const { user } = useAuth();
  const [path, nav] = useLocation();

  return useCallback((items: NewDayItem | NewDayItem[], day = todayKey(new Date())) => {
    if (!user) return;
    const list = Array.isArray(items) ? items : [items];
    const added = list.map((it) => addItem(user.id, day, { ...it, start: it.start ?? suggestFor(user.id, day, it) }));
    const onDay = path === "/";
    toast({
      title: added.length === 1
        ? `${added[0].title}, ${dayName(day)} at ${clock(added[0].start)}`
        : `${added.length} things added to ${dayName(day)}`,
      action: onDay
        ? <ToastAction altText="Undo adding" onClick={() => added.forEach((a) => removeItem(user.id, day, a.id))}>Undo</ToastAction>
        : <ToastAction altText="View the day" onClick={() => nav(`/?day=${day}`)}>View day</ToastAction>,
    });
  }, [user, path, nav]);
}
