// Self-contained tests for the day plan. Run with
// `node --import tsx artifacts/screening-room/src/lib/day.selftest.ts`
import {
  clampStart, clock, dayWindow, lanes, mergeBook, nowMinutes, parseBook, parseTime,
  shiftKey, span, suggestStart, timeValue, todayKey, type DayItem,
} from "./day";

let passed = 0;
function ok(cond: boolean, msg: string) {
  if (!cond) { console.error(`FAIL: ${msg}`); process.exit(1); }
  passed++;
}
const it = (id: string, start: number, dur: number): DayItem => ({ id, kind: "own", title: id, start, dur });

// The day turns over at 4am, not midnight.
ok(todayKey(new Date(2026, 6, 11, 1, 0)) === "2026-07-10", "1am still belongs to the evening before");
ok(todayKey(new Date(2026, 6, 11, 4, 0)) === "2026-07-11", "4am starts the new day");
ok(nowMinutes(new Date(2026, 6, 11, 1, 0)) === 1500, "1am sits after midnight on the strip");
ok(shiftKey("2026-12-31", 1) === "2027-01-01", "days roll over the year");
ok(shiftKey("2026-03-08", 1) === "2026-03-09", "days survive a clock change");

// Times
ok(parseTime("00:30") === 1470 && timeValue(1470) === "00:30", "after midnight round-trips");
ok(parseTime("19:30") === 1170, "evening parses");
ok(parseTime("25:00") === null && parseTime("") === null, "nonsense is refused");
ok(clock(1170) === "7:30 PM" && clock(1440) === "12:00 AM" && clock(720) === "12:00 PM", "clock reads right");
ok(span(90) === "1 h 30 min" && span(60) === "1 h" && span(45) === "45 min", "spans read right");
ok(clampStart(1177) === 1170 && clampStart(0) === 240, "starts snap and stay inside the day");

// Placing something new
ok(suggestStart([], "table", 120, null) === 1170, "a table defaults to 7:30 PM");
ok(suggestStart([], "table", 120, 20 * 60 + 10) === 20 * 60 + 30, "never suggests a time that has passed");
ok(suggestStart([it("a", 1170, 120)], "table", 120, null) === 1290, "moves past what is already planned");
ok(suggestStart([it("a", 1170, 120), it("b", 1290, 60)], "table", 120, null) === 1350, "moves past two in a row");
ok(suggestStart([it("a", 1260, 400)], "film", 120, null) === 1260, "keeps its usual hour when nothing later fits");

// Strip
const l = lanes([it("a", 600, 60), it("b", 630, 60), it("c", 660, 30)]);
ok(l.count === 2 && l.lane.a === 0 && l.lane.b === 1 && l.lane.c === 0, "overlaps take a second lane, then it's reused");
ok(dayWindow([], null).join() === "480,1500", "an empty day shows 8am to 1am");
ok(dayWindow([it("a", 330, 60)], null)[0] === 300, "early items widen the strip");

// Storage
ok(Object.keys(parseBook("not json")).length === 0 && Object.keys(parseBook(null)).length === 0, "bad storage is an empty book");
ok(parseBook(JSON.stringify({ "2026-07-10": [it("a", 600, 60), { nope: 1 }], x: [] }))["2026-07-10"].length === 1, "malformed items are dropped");

// Syncing
const D = "2026-07-10", E = "2026-07-11";
const row = (id: string, day = D, start = 600) => ({ id, day, item: it(id, start, 60) });
const ids = (b: Record<string, { id: string }[]>, day = D) => (b[day] ?? []).map((i) => i.id).sort().join();
ok(ids(mergeBook({}, [row("a"), row("b", E)], new Set())) === "a", "a new device gets the server's plans");
ok(ids(mergeBook({ [D]: [it("a", 600, 60), it("b", 700, 60)] }, [row("a")], new Set())) === "a", "an item removed elsewhere goes");
ok(ids(mergeBook({ [D]: [it("b", 700, 60)] }, [row("a")], new Set(["b"]))) === "a,b", "both devices' additions are kept");
ok(mergeBook({ [D]: [it("a", 900, 60)] }, [row("a")], new Set(["a"]))[D][0].start === 900, "an unsent change isn't overwritten");
ok(ids(mergeBook({}, [row("a")], new Set(["a"]))) === "", "an unsent removal doesn't come back");
ok(ids(mergeBook({ [D]: [it("a", 600, 60)] }, [row("a", E)], new Set()), E) === "a", "an item can change day");

console.log(`day.selftest: ${passed} checks passed`);
