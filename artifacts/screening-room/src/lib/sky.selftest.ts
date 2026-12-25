import type { DayItem } from "./day";
import { minuteAt, nextUp, positionAt, skyAt } from "./sky";

let n = 0;
const ok = (c: boolean, what: string) => { if (!c) throw new Error(`sky: ${what}`); n++; };

const lum = (c: string) => {
  const v = (c.startsWith("#") ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g)!.map(Number))
    .map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

for (let m = 240; m <= 1665; m += 5) {
  const s = skyAt(m);
  ok(contrast(s["--sky-ink"], s["--sky-a"]) >= 4.5, `text reads on the top of the sky at ${m}`);
  ok(contrast(s["--sky-ink"], s["--sky-b"]) >= 4.5, `text reads on the middle of the sky at ${m}`);
  ok(contrast("#ffffff", s["--ground"]) >= 7, `text reads on the ground at ${m}`);
}

const it = (start: number, done = false): DayItem => ({ id: String(start), kind: "own", title: "x", start, dur: 60, done });
const day = [it(600, true), it(780), it(780), it(1200)];
ok(minuteAt(day, 0) === 600 && minuteAt(day, 0.5) === 690 && minuteAt(day, 3) === 1200, "tickets map to their times");
ok(minuteAt(day, -0.2) === 600 && minuteAt(day, 3.2) === 1200, "pulling past the ends stays in the day");
ok(positionAt(day, 690) === 0.5 && positionAt(day, 100) === 0 && positionAt(day, 1500) === 3, "times map back to tickets");
ok(positionAt(day, 780) === 1 && Number.isFinite(positionAt(day, 781)), "two plans at one time are fine");
ok(positionAt([], 700) === 0, "an empty day has a position");
ok(nextUp(day, 700) === 1 && nextUp(day, 900) === 3 && nextUp(day, 1400) === 3, "next up skips what's done or past");
ok(nextUp(day, null) === 1 && nextUp([], 700) === 0, "another day starts at its first open plan");

console.log(`sky: ${n} checks passed`);
