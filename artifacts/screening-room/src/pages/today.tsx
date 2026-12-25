// Home. The day as a sky full of tickets, then what you could add to it, then
// what you've kept so far.
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight, Download, Plus, Search } from "lucide-react";
import "./today.css";
import { DaySky } from "@/components/day-sky";
import { TicketPicks, type Pick } from "@/components/ticket-picks";
import { MonthStars } from "@/components/month-stars";
import { PlanDialog, type PlanDraft } from "@/components/plan-dialog";
import { Icon } from "@/components/kind";
import { DeleteAccount } from "@/components/account-menu";
import { FollowUpCard } from "@/components/followup-card";
import { MomentsCard } from "@/components/moments-card";
import { EveningInvite } from "@/components/evening-invite";
import { filmPlan, openPalette, placePlan, tablePlan } from "@/components/command-palette";
import { ToastAction } from "@/components/ui/toast";
import { useAuth } from "@/hooks/use-auth";
import { useLists } from "@/hooks/use-lists";
import { suggestFor, useAddToDay } from "@/hooks/use-add-to-day";
import { useTonight } from "@/hooks/use-tonight";
import { toast } from "@/hooks/use-toast";
import { addItem, removeItem, restoreItem, updateItem, useDayBook, useDaySynced } from "@/lib/day-store";
import {
  clock, keyToDate, nowMinutes, shiftKey, sortDay, suggestStart, todayKey,
  type DayItem, type DayKind, type NewDayItem,
} from "@/lib/day";
import { downloadDayIcs } from "@/lib/handoffs";
import type { TonightPick } from "@/lib/tonight";
import { IMG_BASE } from "@/types";

const KIND: Record<TonightPick["kind"], DayKind> = { place: "place", dining: "table", film: "film" };
const LENGTH: Record<DayKind, number> = { place: 90, table: 120, film: 120, own: 60 };
const CHOICES: { kind: DayKind; label: string; page?: string }[] = [
  { kind: "film", label: "Watch", page: "/films" },
  { kind: "table", label: "Eat out", page: "/dining" },
  { kind: "place", label: "Go somewhere", page: "/places" },
  { kind: "own", label: "My own plan" },
];

function suggested(p: TonightPick): Pick {
  const kind = KIND[p.kind];
  const img = p.img && (kind === "film" ? `${IMG_BASE}${p.img}` : p.img);
  return {
    why: p.reason.replaceAll(" · ", ", "),
    item: { kind, title: p.title, sub: p.sub.replaceAll(" · ", ", "), href: p.href, dur: LENGTH[kind], ...(img ? { img } : {}) },
  };
}

/** The clock, to the minute, so the now line and "Today" stay honest. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function Today() {
  const { user } = useAuth();
  const [, nav] = useLocation();
  const query = new URLSearchParams(useSearch());
  const asked = query.get("day");
  const now = useNow();
  const today = todayKey(now);
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(keyToDate(asked).getTime()) ? asked : today;
  const isToday = day === today;
  const nowMin = isToday ? nowMinutes(now) : null;

  const book = useDayBook(user?.id);
  const synced = useDaySynced();
  const items = useMemo(() => sortDay(book[day] ?? []), [book, day]);
  const add = useAddToDay();
  const lists = useLists(user?.id);
  const { plan } = useTonight();
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const writeOwn = () => setDraft({ start: suggestStart(items, "own", 60, nowMin) });

  // Search can ask for a blank plan from any page.
  const own = query.has("own");
  useEffect(() => {
    if (!own) return;
    nav("/", { replace: true });
    writeOwn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own]);

  const { wantFilms, seenFilms, wantTables, wantPlaces, beenPlaces } = lists;
  const saved = useMemo(() => [
    ...wantFilms.slice(0, 8).map((f) => filmPlan({ ...f, media_type: f.media_type as "movie" | "tv", tmdb_id: Number(f.tmdb_id) })),
    ...wantTables.slice(0, 4).map(tablePlan),
    ...wantPlaces.slice(0, 4).map(placePlan),
  ], [wantFilms, wantTables, wantPlaces]);
  // Plans made before tickets had pictures find theirs in the lists.
  const pictures = useMemo(() => new Map([
    ...[...wantFilms, ...seenFilms].map((f) => filmPlan({ ...f, media_type: f.media_type as "movie" | "tv", tmdb_id: Number(f.tmdb_id) })),
    ...[...wantPlaces, ...beenPlaces].map(placePlan),
  ].map((p) => [p.href, p.img])), [wantFilms, seenFilms, wantPlaces, beenPlaces]);

  if (!user) return null;
  const uid = user.id;
  const go = (d: string) => nav(d === today ? "/" : `/?day=${d}`);
  const put = (it: NewDayItem | NewDayItem[]) => add(it, day);
  const planned = new Set(items.map((i) => i.href).filter(Boolean));

  const tonight = isToday && plan ? plan.picks.map(suggested) : [];
  const picks = [...tonight, ...saved.filter((s) => !tonight.some((t) => t.item.href === s.href)).map((item) => ({ item }))];

  function remove(item: DayItem) {
    setDraft(null);
    removeItem(uid, day, item.id);
    toast({
      title: `${item.title} removed`,
      action: <ToastAction altText="Undo removing" onClick={() => restoreItem(uid, day, item)}>Undo</ToastAction>,
    });
  }

  async function keep(item: DayItem) {
    updateItem(uid, day, item.id, { done: true });
    let undone = false, unrecord: (() => void) | undefined;
    const t = toast({
      title: `${item.title} kept`,
      action: (
        <ToastAction altText="Undo" onClick={() => { undone = true; updateItem(uid, day, item.id, { done: false }); unrecord?.(); }}>Undo</ToastAction>
      ),
    });
    const record = await lists.record(item);
    if (undone) record?.undo();
    else if (record) { unrecord = record.undo; t.update({ id: t.id, description: record.what }); }
  }

  function move(item: DayItem, start: number) {
    updateItem(uid, day, item.id, { start });
    toast({
      title: `${item.title} moved to ${clock(start)}`,
      action: <ToastAction altText="Undo moving" onClick={() => updateItem(uid, day, item.id, { start: item.start })}>Undo</ToastAction>,
    });
  }

  function save(v: { title: string; start: number; dur: number }) {
    if (draft?.item) updateItem(uid, day, draft.item.id, v);
    else addItem(uid, day, { kind: "own", ...v });
    setDraft(null);
  }

  function exportDay() {
    downloadDayIcs(items.map((i) => {
      const start = keyToDate(day);
      start.setMinutes(i.start);
      return { title: i.title, start, durationMin: i.dur, description: i.sub };
    }), `screening-room-${day}`);
  }

  function choose(kind: DayKind, page?: string) {
    const pick = tonight.find((t) => t.item.kind === kind) ?? picks.find((p) => p.item.kind === kind);
    if (!page) writeOwn();
    else if (pick) put(pick.item);
    else nav(page);
  }

  const date = keyToDate(day);
  const kept = items.filter((i) => i.done).length;

  return (
    <div className="today sky-scope">
      <DaySky
        key={day} items={items} now={nowMin}
        picture={(i) => (i.href ? pictures.get(i.href) : undefined)}
        onMove={move} onDone={(i) => void keep(i)} onEdit={(item) => setDraft({ item, start: item.start })}
        onReopen={(i) => updateItem(uid, day, i.id, { done: false })}
        head={(
          <div className="day-head">
            <div>
              <h1>{isToday ? "Today" : format(date, "EEEE")}</h1>
              <p>
                {format(date, isToday ? "EEEE d MMMM" : "d MMMM")}
                <span>{!items.length ? "Nothing planned yet" : kept === items.length ? "Whole day kept" : `${kept} of ${items.length} kept`}</span>
              </p>
            </div>
            <div className="day-nav">
              {!isToday && <button className="btn" onClick={() => go(today)}>Today</button>}
              <button className="icon-btn" onClick={() => go(shiftKey(day, -1))} aria-label="Day before"><ChevronLeft size={22} strokeWidth={2.2} aria-hidden /></button>
              <button className="icon-btn" onClick={() => go(shiftKey(day, 1))} aria-label="Day after"><ChevronRight size={22} strokeWidth={2.2} aria-hidden /></button>
              <button className="icon-btn" onClick={openPalette} aria-label="Search"><Search size={20} strokeWidth={2.2} aria-hidden /></button>
            </div>
          </div>
        )}
        empty={(
          <div className="sky-blank">
            <h2>What sounds good {isToday ? "today" : `on ${format(date, "EEEE")}`}?</h2>
            <p>Choose one and we'll print your first ticket.</p>
            <div className="sky-kinds">
              {CHOICES.map((c) => (
                <button key={c.kind} className={`kind-${c.kind}`} onClick={() => choose(c.kind, c.page)}><Icon name={c.kind} size={32} />{c.label}</button>
              ))}
            </div>
          </div>
        )}
      />

      <div className="page today-body">
        <TicketPicks picks={picks} planned={planned} timeFor={(it) => suggestFor(uid, day, it)} onAdd={put}>
          <button className="btn" onClick={writeOwn}><Plus size={18} strokeWidth={2.2} aria-hidden /> Write your own</button>
          {items.length > 0 && <button className="btn" onClick={exportDay}><Download size={18} strokeWidth={2.2} aria-hidden /> Export day</button>}
        </TicketPicks>
        {!saved.length && (
          <p className="quiet">
            Save a <Link href="/films" className="lnk">film</Link>, a <Link href="/dining" className="lnk">table</Link> or
            a <Link href="/places" className="lnk">place</Link> and it waits here too.
          </p>
        )}

        <MonthStars book={book} day={day} today={today} onOpen={(d) => { go(d); window.scrollTo({ top: 0 }); }} />

        <div className="today-cols">
          {isToday && <FollowUpCard />}
          {isToday && <MomentsCard />}
          <EveningInvite />
          <Record lists={lists} />
        </div>

        <footer className="foot">
          <p>
            This product uses the TMDB API but is not endorsed or certified by TMDB.
            Place data and reviews powered by Google.
            {synced === false && " Your day plans are saved on this device but haven't synced yet."}
          </p>
          <p className="foot-links">
            <Link href="/privacy" className="lnk">Privacy and terms</Link>
            <DeleteAccount />
          </p>
        </footer>
      </div>

      <PlanDialog draft={draft} items={items} onClose={() => setDraft(null)} onSave={save} onRemove={remove} />
    </div>
  );
}

type Lists = ReturnType<typeof useLists>;

/** What's been tracked so far, by kind. */
function Record({ lists }: { lists: Lists }) {
  const last = lists.seenFilms[0];
  return (
    <section>
      <h2 className="h2">Kept so far</h2>
      <dl className="kept">
        <div><dt><Link href="/films">Films and series watched</Link></dt><dd>{lists.seenFilms.length}</dd></div>
        <div><dt><Link href="/dining">Tables been to</Link></dt><dd>{lists.beenTables.length}</dd></div>
        <div><dt><Link href="/places">Places been to</Link></dt><dd>{lists.beenPlaces.length}</dd></div>
      </dl>
      {last && <p className="quiet">Last watched: <Link className="lnk" href={`/films/${last.media_type}/${last.tmdb_id}`}>{last.title}</Link></p>}
    </section>
  );
}
