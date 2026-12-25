// Home. The day you're planning, then what you could put in it, then what
// you've kept so far.
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { format } from "date-fns";
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import "./today.css";
import { PageHead } from "@/components/page-head";
import { DayStrip } from "@/components/day-strip";
import { PlanDialog, type PlanDraft } from "@/components/plan-dialog";
import { KindIcon } from "@/components/kind";
import { DeleteAccount } from "@/components/account-menu";
import { FollowUpCard } from "@/components/followup-card";
import { MomentsCard } from "@/components/moments-card";
import { TonightCard } from "@/components/tonight-card";
import { EveningInvite } from "@/components/evening-invite";
import { filmPlan, openPalette, placePlan, tablePlan } from "@/components/command-palette";
import { ToastAction } from "@/components/ui/toast";
import { useAuth } from "@/hooks/use-auth";
import { useLists } from "@/hooks/use-lists";
import { useAddToDay } from "@/hooks/use-add-to-day";
import { toast } from "@/hooks/use-toast";
import { addItem, removeItem, restoreItem, updateItem, useDayBook, useDaySynced } from "@/lib/day-store";
import {
  clock, keyToDate, nowMinutes, overlaps, shiftKey, sortDay, span, suggestStart, todayKey,
  type DayItem, type NewDayItem,
} from "@/lib/day";
import { downloadDayIcs } from "@/lib/handoffs";
import { IMG_BASE } from "@/types";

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
  const asked = new URLSearchParams(useSearch()).get("day");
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
  const [draft, setDraft] = useState<PlanDraft | null>(null);

  if (!user) return null;
  const uid = user.id;
  const go = (d: string) => nav(d === today ? "/" : `/?day=${d}`);
  const put = (it: NewDayItem | NewDayItem[]) => add(it, day);
  const planned = new Set(items.map((i) => i.href).filter(Boolean));

  function remove(item: DayItem) {
    setDraft(null);
    removeItem(uid, day, item.id);
    toast({
      title: `${item.title} removed`,
      action: <ToastAction altText="Undo removing" onClick={() => restoreItem(uid, day, item)}>Undo</ToastAction>,
    });
  }

  async function tick(item: DayItem) {
    updateItem(uid, day, item.id, { done: !item.done });
    if (item.done) return;
    const what = await lists.record(item);
    if (what) toast({ title: what, description: item.title });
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

  const date = keyToDate(day);
  const left = items.filter((i) => !i.done).length;

  return (
    <div>
      <PageHead title={isToday ? "Today" : format(date, "EEEE")}>
        <div className="day-nav">
          <button className="icon-btn" onClick={() => go(shiftKey(day, -1))} aria-label="Day before"><ChevronLeft size={18} strokeWidth={1.5} aria-hidden /></button>
          {!isToday && <button className="btn" onClick={() => go(today)}>Today</button>}
          <button className="icon-btn" onClick={() => go(shiftKey(day, 1))} aria-label="Day after"><ChevronRight size={18} strokeWidth={1.5} aria-hidden /></button>
        </div>
      </PageHead>

      <div className="page today">
        <section className="day" aria-label="Your day">
          <div className="day-top">
            <div>
              <h2 className="day-date">{format(date, "EEEE d MMMM")}</h2>
              <p className="day-sum">
                {!items.length ? "Nothing planned yet"
                  : !left ? "All done"
                  : `${items.length} planned, ${left} to go`}
              </p>
            </div>
            <div className="day-tools">
              {items.length > 0 && (
                <button className="btn" onClick={exportDay}><Download size={16} strokeWidth={1.5} aria-hidden /> Export</button>
              )}
              <button className="btn btn-primary" onClick={() => setDraft({ start: suggestStart(items, "own", 60, nowMin) })}>
                <Plus size={16} strokeWidth={1.5} aria-hidden /> Add
              </button>
            </div>
          </div>

          <DayStrip
            items={items} now={nowMin}
            onMove={(id, start) => updateItem(uid, day, id, { start })}
            onOpen={(item) => setDraft({ item, start: item.start })}
            onEmpty={(start) => setDraft({ start })}
          />

          {items.length > 0 ? (
            <ol className="prog">
              {items.map((it, i) => {
                const prev = items[i - 1];
                const gap = prev ? it.start - (prev.start + prev.dur) : 0;
                const clash = items.find((o) => o.id !== it.id && o.start <= it.start && overlaps(o, it));
                const live = nowMin !== null && !it.done && nowMin >= it.start && nowMin < it.start + it.dur;
                return (
                  <li key={it.id}>
                    {gap >= 60 && (
                      <button className="prog-gap" onClick={() => setDraft({ start: prev.start + prev.dur })}>
                        {span(gap)} free
                      </button>
                    )}
                    <div className={`prog-row${it.done ? " done" : ""}${live ? " live" : ""}`}>
                      <button
                        className="tick" role="checkbox" aria-checked={!!it.done} aria-label={`Done: ${it.title}`}
                        onClick={() => void tick(it)}
                      >
                        <Check size={14} strokeWidth={2.5} aria-hidden />
                      </button>
                      <button className="prog-time" onClick={() => setDraft({ item: it, start: it.start })} aria-label={`Change time: ${it.title}, ${clock(it.start)}`}>
                        {clock(it.start)}
                      </button>
                      <KindIcon kind={it.kind} size={18} />
                      <div className="prog-body">
                        {it.href ? <Link href={it.href} className="prog-title">{it.title}</Link> : <span className="prog-title">{it.title}</span>}
                        <span className="prog-sub">
                          {clash ? <em>Overlaps {clash.title}</em> : live ? <em>On now, until {clock(it.start + it.dur)}</em> : it.sub || span(it.dur)}
                        </span>
                      </div>
                      <button className="btn prog-edit" onClick={() => setDraft({ item: it, start: it.start })} aria-label={`Edit ${it.title}`}>Edit</button>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="day-empty">
              <p>
                Search for a film, table or place, add something of your own{isToday ? ", or start from tonight's suggestion below" : ", or pick from your lists below"}.
              </p>
              <button className="btn" onClick={openPalette}>Search</button>
            </div>
          )}
        </section>

        <div className="today-cols">
          <div className="today-main">
            {isToday && <TonightCard onAdd={put} planned={planned} />}
            <Shelf lists={lists} planned={planned} onAdd={put} />
          </div>
          <aside className="today-side">
            {isToday && <FollowUpCard />}
            {isToday && <MomentsCard />}
            <EveningInvite />
            <Record lists={lists} />
          </aside>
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

/** Things already saved, one press away from the plan. */
function Shelf({ lists, planned, onAdd }: { lists: Lists; planned: Set<string | undefined>; onAdd: (i: NewDayItem) => void }) {
  const films = lists.wantFilms.slice(0, 8);
  const rows = [...lists.wantTables.slice(0, 4).map(tablePlan), ...lists.wantPlaces.slice(0, 4).map(placePlan)];
  if (!films.length && !rows.length) {
    return (
      <section>
        <h2 className="h2">From your lists</h2>
        <p className="quiet">
          Save a <Link href="/films" className="lnk">film</Link>, a <Link href="/dining" className="lnk">table</Link> or
          a <Link href="/places" className="lnk">place</Link> and it waits here, ready to add.
        </p>
      </section>
    );
  }
  const addBtn = (it: NewDayItem) => {
    const on = planned.has(it.href);
    return (
      <button className="icon-btn" disabled={on} onClick={() => onAdd(it)} aria-label={on ? `${it.title} is in the plan` : `Add ${it.title} to this day`}>
        {on ? <Check size={18} strokeWidth={1.5} aria-hidden /> : <CalendarPlus size={18} strokeWidth={1.5} aria-hidden />}
      </button>
    );
  };
  return (
    <section>
      <h2 className="h2">From your lists</h2>
      {films.length > 0 && (
        <div className="posters">
          {films.map((f) => {
            const it = filmPlan({ media_type: f.media_type as "movie" | "tv", tmdb_id: Number(f.tmdb_id), title: f.title, year: f.year });
            return (
              <div className="poster-card" key={it.href}>
                <Link href={it.href} aria-label={f.title}>
                  {f.poster_path ? <img src={`${IMG_BASE}${f.poster_path}`} alt="" loading="lazy" /> : <span>{f.title}</span>}
                </Link>
                <div><span title={f.title}>{f.title}</span>{addBtn(it)}</div>
              </div>
            );
          })}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="rows">
          {rows.map((it) => (
            <li key={it.href}>
              <KindIcon kind={it.kind} size={18} />
              <Link href={it.href}><span>{it.title}</span><small>{it.sub}</small></Link>
              {addBtn(it)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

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
