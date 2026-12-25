// The day as a sky. The sun's path is when, the tickets are what, and a stub
// torn off a finished ticket flies up and becomes a star.
//
// React draws the tickets and icons; SkyEngine moves them. Dragging repaints
// every frame, so positions are written straight to the elements instead of
// going through state.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link } from "wouter";
import { ChevronDown, Pencil, Undo2 } from "lucide-react";
import "./day-sky.css";
import { Icon } from "@/components/kind";
import { SNAP, clampStart, clock, dayWindow, overlaps, type DayItem } from "@/lib/day";
import { lastAdded } from "@/lib/day-store";
import { minuteAt, nextUp, positionAt, skyAt } from "@/lib/sky";

interface Props {
  items: DayItem[];
  /** Minutes on this day's clock, or null when the day isn't today. */
  now: number | null;
  head: ReactNode;
  /** Shown in place of tickets when the day is empty. */
  empty?: ReactNode;
  picture?: (item: DayItem) => string | undefined;
  onMove: (item: DayItem, start: number) => void;
  onDone: (item: DayItem) => void;
  onReopen?: (item: DayItem) => void;
  onEdit?: (item: DayItem) => void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TICKET = 264;
const TEAR = 95; // how far a stub is pulled before it gives

/** A small tap on phones that can do it. */
export function buzz(pattern: number | number[]) {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}

function burst(x: number, y: number, n: number) {
  const colors = ["#ffe27a", "#ffffff", "#ffc92e"];
  for (let i = 0; i < n; i++) {
    const e = document.createElement("i"), a = Math.random() * 6.28, d = 50 + Math.random() * 110, s = 6 + Math.random() * 8;
    e.className = "sky-bit";
    e.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s * (i % 2 ? 1 : 0.45)}px;background:${colors[i % 3]}`;
    document.body.append(e);
    e.animate([
      { transform: "none" },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 30}px) rotate(${a * 200}deg)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${Math.cos(a) * d * 1.1}px,${Math.sin(a) * d + 70}px) rotate(${a * 300}deg) scale(.4)`, opacity: 0 },
    ], { duration: 800 + Math.random() * 400, easing: "cubic-bezier(.15,.7,.3,1)" }).onfinish = () => e.remove();
  }
}

class SkyEngine {
  /** Where we are in the row of tickets; 1.5 is halfway between two. */
  pos = 0;
  min = 780;
  /** The ticket we're on or heading to. */
  focus = "";
  /** Give keyboard focus back to this icon after React redraws. */
  refocus = "";
  swipe: { x: number; from: number; t: number; moved: boolean; id: number } | null = null;
  /** True just after a drag, so the click that follows it is ignored. */
  dragged = false;
  private raf = 0;
  private advance = 0;
  private known: Set<string> | null = null;
  private range: [number, number] = [480, 1500];
  private size = { w: 0, h: 0 };

  constructor(readonly el: HTMLElement, readonly props: () => Props) {}

  get items() { return this.props().items; }
  private all(sel: string) { return this.el.querySelectorAll<HTMLElement>(sel); }
  private one(sel: string) { return this.el.querySelector<HTMLElement>(sel)!; }
  private node(id: string) { return [...this.all(".sky-node")].find((n) => n.dataset.id === id); }

  // ── The path ──
  private get small() { return this.size.w < 640; }
  private get pad() { return this.small ? 34 : 90; }
  point(min: number): [number, number] {
    const { w, h } = this.size, [a, b] = this.range, x = clamp((min - a) / (b - a), 0, 1);
    return [this.pad + x * (w - 2 * this.pad), h * (this.small ? 0.28 : 0.29) - Math.sin(Math.PI * x) * h * (this.small ? 0.12 : 0.17)];
  }
  minuteUnder(clientX: number) {
    const r = this.el.getBoundingClientRect(), [a, b] = this.range;
    return clamp(a + ((b - a) * (clientX - r.left - this.pad)) / (r.width - 2 * this.pad), a, b);
  }
  place(e: HTMLElement, min: number) { const [x, y] = this.point(min); e.style.translate = `${x}px ${y}px`; }

  /** Everything that depends on size or on the plan, but not on the moment. */
  layout() {
    const { w, h } = (this.size = { w: this.el.clientWidth, h: this.el.clientHeight });
    const { items, now } = this.props();
    this.range = dayWindow(items, now);
    const [a, b] = this.range;
    this.one(".sky-path").setAttribute("d", `M${Array.from({ length: 61 }, (_, i) => this.point(a + ((b - a) * i) / 60).join(" ")).join("L")}`);
    this.all(".sky-star").forEach((s) => { s.setAttribute("cx", String(Number(s.dataset.x) * w)); s.setAttribute("cy", String(Number(s.dataset.y) * h * 0.72)); });
    this.all(".sky-node").forEach((n) => { const it = items.find((i) => i.id === n.dataset.id); if (it) this.place(n, it.start); });
    const dot = this.one(".sky-now");
    dot.hidden = now === null;
    if (now !== null) this.place(dot, now);
    this.links();
  }
  /** The line joining what's been kept. */
  links(held?: { id: string; min: number }) {
    this.one(".sky-links").setAttribute("points", this.items.filter((i) => i.done)
      .map((i) => (i.id === held?.id ? held.min : i.start)).sort((x, y) => x - y).map((m) => this.point(m).join(",")).join(" "));
  }

  /** The moment: colour, sun and tickets. */
  paint() {
    const { items, now } = this.props();
    const scope = this.el.closest<HTMLElement>(".sky-scope") ?? this.el;
    for (const [k, v] of Object.entries(skyAt(this.min))) scope.style.setProperty(k, v);
    const orb = this.one(".sky-orb");
    this.place(orb, this.min);
    orb.lastElementChild!.textContent = clock(Math.round(this.min / 5) * 5);
    orb.setAttribute("aria-valuenow", String(Math.round(this.min)));
    orb.setAttribute("aria-valuetext", clock(Math.round(this.min)));

    const step = clamp(this.size.w * 0.2, TICKET * 0.9, TICKET * 1.06), near = Math.round(this.pos);
    this.all(".tk").forEach((t, k) => {
      const d = k - this.pos, far = Math.min(Math.abs(d), 3), on = k === near;
      t.style.transform = `translate(${d * step}px,${far ** 1.4 * 17}px) rotate(${d * 4.5}deg) scale(${1 - far * 0.085})`;
      t.style.zIndex = String(20 - Math.round(far * 2));
      t.style.visibility = Math.abs(d) > 3.4 ? "hidden" : "";
      t.classList.toggle("on", on);
      t.querySelectorAll<HTMLElement>("a, button").forEach((b) => { b.tabIndex = on ? 0 : -1; });
    });
    this.all(".sky-node").forEach((n) => n.classList.toggle("on", n.dataset.id === items[near]?.id));
    this.one(".sky-back").hidden = now === null || !items.length || near === nextUp(items, now) || !!this.advance;
  }

  stop() { clearTimeout(this.advance); this.advance = 0; }
  grab() { cancelAnimationFrame(this.raf); this.stop(); }

  go(to: number) {
    cancelAnimationFrame(this.raf);
    const items = this.items;
    if (!items.length) return;
    to = clamp(to, 0, items.length - 1);
    this.focus = items[to].id;
    const from = this.pos, was = this.min, will = items[to].start;
    if (still()) { this.pos = to; this.min = will; this.paint(); return; }
    const began = performance.now(), ms = Math.min(900, 380 + Math.abs(to - from) * 130);
    const frame = (t: number) => {
      const q = clamp((t - began) / ms, 0, 1), e = 1 - (1 - q) ** 3;
      this.pos = from + (to - from) * e;
      this.min = was + (will - was) * e;
      this.paint();
      if (q < 1) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }
  goTo(id: string) { this.go(this.items.findIndex((i) => i.id === id)); }
  goNext() { this.go(nextUp(this.items, this.props().now)); }

  /** After React has drawn a changed plan. */
  sync() {
    const { items, now } = this.props(), known = this.known;
    this.known = new Set(items.map((i) => i.id));
    this.layout();
    const added = known && lastAdded.id && !known.has(lastAdded.id) ? items.findIndex((i) => i.id === lastAdded.id) : -1;
    if (!items.length) {
      this.grab();
      this.pos = 0; this.focus = ""; this.min = now ?? 780;
    } else if (!known?.size && added < 0) {
      // Opening the day: run through it, from the first ticket to the next one up.
      this.pos = 0; this.min = items[0].start;
      this.focus = items[0].id;
      this.paint();
      this.goNext();
      return;
    } else if (added >= 0) {
      this.grab();
      this.pos = added; this.min = items[added].start; this.focus = items[added].id;
      this.print(added);
    } else {
      // Keep looking at the same ticket when others come, go or change places.
      const at = items.findIndex((i) => i.id === this.focus);
      const to = at < 0 ? clamp(Math.round(this.pos), 0, items.length - 1) : at;
      if (!this.swipe && !this.advance) {
        cancelAnimationFrame(this.raf);
        this.pos = to; this.min = items[to].start; this.focus = items[to].id;
      }
    }
    this.paint();
    if (this.refocus) { this.node(this.refocus)?.focus({ preventScroll: true }); this.refocus = ""; }
  }

  private print(i: number) {
    if (this.el.getBoundingClientRect().top < -80) this.el.scrollIntoView({ behavior: still() ? "auto" : "smooth" });
    if (still()) return;
    this.all(".tk")[i]?.firstElementChild?.animate(
      [{ clipPath: "inset(0 0 100% 0)", transform: "translateY(-50px)" }, { clipPath: "inset(0)", transform: "none" }],
      { duration: 800, delay: 200, fill: "backwards", easing: "steps(16)" });
  }

  tear(stub: HTMLElement, item: DayItem) {
    if (item.done) return;
    buzz([16, 24, 16, 24, 36]);
    const r = stub.getBoundingClientRect(), box = this.el.getBoundingClientRect(), [x, y] = this.point(item.start);
    const from = stub.style.transform || "none", piece = stub.cloneNode(true) as HTMLElement;
    const last = this.items.every((i) => i.done || i.id === item.id);
    if (document.activeElement === stub) this.refocus = item.id;
    this.stop();
    this.focus = item.id;
    if (!last) this.advance = window.setTimeout(() => { this.advance = 0; if (!this.swipe) this.goNext(); }, 1700);
    this.props().onDone(item);

    if (still()) return;
    const land = () => {
      burst(box.left + x, box.top + y, last ? 60 : 18);
      this.node(item.id)?.animate([{ scale: 0.2 }, { scale: 1.7, offset: 0.5 }, { scale: 1.16 }], { duration: 520, easing: "ease-out" });
      buzz(20);
    };
    piece.setAttribute("aria-hidden", "true");
    piece.tabIndex = -1;
    piece.classList.add("flying", `kind-${item.kind}`);
    piece.style.left = `${r.left}px`;
    piece.style.top = `${r.top}px`;
    document.body.append(piece);
    const cx = box.left + x - r.left - TICKET / 2, cy = box.top + y - r.top - 39;
    piece.animate([
      { transform: from },
      { transform: "translate(14px,46px) rotate(20deg)", offset: 0.24, easing: "cubic-bezier(.5,0,.3,1)" },
      { transform: `translate(${cx * 0.55 + 50}px,${cy * 0.6}px) rotate(190deg) scale(.5)`, offset: 0.66 },
      { transform: `translate(${cx}px,${cy}px) rotate(360deg) scale(.1)` },
    ], { duration: 900, fill: "forwards" }).onfinish = () => { piece.remove(); land(); };
  }
}

/** Stars scattered the same way every time. */
const scatter = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const STARS = Array.from({ length: 80 }, (_, i) => ({ x: scatter(i + 1), y: scatter(i + 301), r: 0.8 + (i % 4) * 0.45 }));

/** Rooftops, drawn once and wide enough for any screen; the overflow is clipped. */
const CITY = (() => {
  const W = 2600, H = 200;
  let near = `M0 ${H}`, far = `M0 ${H}`;
  const windows: [number, number][] = [];
  for (let x = 0, k = 0; x < W; k++) {
    const b = 54 + ((k * 29) % 60), top = H - 106 - ((k * 53) % 88);
    far += `L${x} ${top}L${x + b} ${top}`;
    x += b;
  }
  for (let x = 0, i = 0; x < W; i++) {
    const b = 38 + ((i * 37) % 46), h = 64 + ((i * 71) % 95) * (0.55 + 0.45 * Math.sin(i));
    near += `L${x} ${H - h}L${x + b / 2} ${H - h - (i % 5 === 2 ? 26 : 0)}L${x + b} ${H - h}`;
    for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) if ((i * 7 + a * 5 + c * 3) % 4 === 0) windows.push([x + 9 + a * 11, H + 14 - h + c * 16]);
    x += b;
  }
  return { near: `${near}V${H}Z`, far: `${far}V${H}Z`, windows };
})();

export function DaySky(props: Props) {
  const { items, now, head, empty, picture, onReopen, onEdit } = props;
  const root = useRef<HTMLElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const engine = useRef<SkyEngine>(null);
  const pull = useRef<{ x: number; y: number; on: boolean; tick: number } | null>(null);
  const hold = useRef<{ x: number; on: boolean; start: number } | null>(null);
  const spent = useRef(false); // the gesture already did its work; ignore the click after it

  useLayoutEffect(() => {
    engine.current ??= new SkyEngine(root.current!, () => latest.current);
    engine.current.sync();
  }, [items]);
  useLayoutEffect(() => { engine.current!.layout(); engine.current!.paint(); }, [now]);

  useEffect(() => {
    const s = engine.current!, el = root.current!, deck = el.querySelector<HTMLElement>(".sky-deck")!;
    const resize = new ResizeObserver(() => { s.layout(); s.paint(); });
    resize.observe(el);

    const move = (e: PointerEvent) => {
      const w = s.swipe;
      if (w?.id === e.pointerId) {
        const dx = e.clientX - w.x;
        if (!w.moved && Math.abs(dx) < 7) return;
        if (!w.moved) { w.moved = true; s.grab(); }
        s.pos = clamp(w.from - dx / 230, -0.25, s.items.length - 0.75);
        s.min = minuteAt(s.items, s.pos);
        s.paint();
      } else if (e.pointerType === "mouse" && !still()) {
        const t = (e.target as Element).closest?.<HTMLElement>(".tk.on");
        if (!t || !el.contains(t)) return;
        const r = t.getBoundingClientRect();
        t.style.setProperty("--ry", `${((e.clientX - r.x) / r.width - 0.5) * 15}deg`);
        t.style.setProperty("--rx", `${(0.5 - (e.clientY - r.y) / r.height) * 10}deg`);
      }
    };
    const end = (e: PointerEvent) => {
      const w = s.swipe;
      if (w?.id !== e.pointerId) return;
      s.swipe = null;
      if (!w.moved) return;
      s.dragged = true;
      setTimeout(() => { s.dragged = false; }, 60);
      const dx = e.clientX - w.x, flick = Math.abs(dx / (performance.now() - w.t)) > 0.35;
      let to = Math.round(s.pos);
      if (flick && to === Math.round(w.from)) to -= Math.sign(dx);
      buzz(8);
      s.go(to);
    };
    let turned = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !s.items.length) return;
      e.preventDefault();
      if (performance.now() - turned < 320 || Math.abs(e.deltaX) < 12) return;
      turned = performance.now();
      s.stop();
      s.go(Math.round(s.pos) + Math.sign(e.deltaX));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    deck.addEventListener("wheel", wheel, { passive: false });
    return () => {
      resize.disconnect();
      s.grab();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      deck.removeEventListener("wheel", wheel);
    };
  }, []);

  const sky = () => engine.current!;

  // ── The stub: it resists, then gives ──
  function pullStart(e: React.PointerEvent<HTMLElement>) {
    if (e.button) return;
    pull.current = { x: e.clientX, y: e.clientY, on: false, tick: 0 };
    spent.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pullMove(e: React.PointerEvent<HTMLElement>, item: DayItem) {
    const g = pull.current, b = e.currentTarget;
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) {
      if (dy <= 8 || dy <= Math.abs(dx) || sky().swipe?.moved) return;
      g.on = true;
      sky().swipe = null;
      b.classList.add("pulled");
    }
    const d = Math.max(0, dy);
    b.style.transform = `rotate(${Math.min(1, d / TEAR) * 13}deg) translateY(${d * 0.42}px)`;
    if (d >= TEAR) { pull.current = null; sky().tear(b, item); }
    else if (Math.floor(d / 16) !== g.tick) { g.tick = Math.floor(d / 16); buzz(5); }
  }
  function pullEnd(e: React.PointerEvent<HTMLElement>) {
    const b = e.currentTarget;
    if (pull.current?.on) {
      spent.current = true;
      const from = b.style.transform;
      b.classList.remove("pulled");
      b.style.transform = "";
      if (!still()) b.animate([{ transform: from }, { transform: "rotate(-3deg)", offset: 0.6 }, { transform: "none" }], { duration: 380, easing: "ease-out" });
    }
    pull.current = null;
  }

  // ── An icon on the path: drag it to change the time ──
  function moveTo(item: DayItem, start: number) {
    sky().stop();
    sky().focus = sky().refocus = item.id;
    props.onMove(item, start);
  }
  function holdMove(e: React.PointerEvent<HTMLElement>, item: DayItem) {
    const g = hold.current, n = e.currentTarget;
    if (!g) return;
    if (!g.on) {
      if (Math.abs(e.clientX - g.x) < 7) return;
      g.on = true;
      n.classList.add("held");
      buzz(12);
    }
    const start = clampStart(sky().minuteUnder(e.clientX));
    if (start !== g.start) { g.start = start; buzz(4); }
    sky().place(n, start);
    sky().links({ id: item.id, min: start });
    n.querySelector("b")!.textContent = clock(start);
  }
  function holdEnd(e: React.PointerEvent<HTMLElement>, item: DayItem, keep: boolean) {
    const g = hold.current, n = e.currentTarget;
    hold.current = null;
    if (!g?.on) return;
    spent.current = true;
    n.classList.remove("held");
    n.querySelector("b")!.textContent = item.title;
    if (keep && g.start !== item.start) moveTo(item, g.start);
    else sky().layout();
  }

  const note = (it: DayItem) => {
    if (it.done) return it.sub;
    const clash = items.find((o) => o.id !== it.id && o.start <= it.start && overlaps(o, it));
    if (clash) return `Overlaps ${clash.title}`;
    if (now !== null && now >= it.start && now < it.start + it.dur) return `On now, until ${clock(it.start + it.dur)}`;
    return it.sub;
  };

  return (
    <section ref={root} className="sky" aria-label="Your day">
      <svg className="sky-art" aria-hidden="true">{STARS.map((s, i) => <circle key={i} className="sky-star" r={s.r} data-x={s.x} data-y={s.y} />)}</svg>
      <svg className="sky-art" aria-hidden="true"><path className="sky-path" /><polyline className="sky-links" /></svg>
      <svg className="sky-city" width="2600" height="200" aria-hidden="true">
        <path className="far" d={CITY.far} /><path d={CITY.near} />
        {CITY.windows.map(([x, y]) => <rect key={`${x},${y}`} x={x} y={y} width="5" height="8" rx="1" />)}
      </svg>

      <div className="sky-head">{head}</div>
      <button className="sky-back" hidden onClick={() => sky().goNext()}>Back to now</button>

      <i className="sky-now" />
      <div
        className="sky-orb" role="slider" tabIndex={0} aria-label="Time of day"
        aria-valuemin={240} aria-valuemax={1665} aria-valuenow={780}
        onPointerDown={(e) => { if (e.button) return; sky().grab(); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const s = sky();
          s.min = s.minuteUnder(e.clientX);
          s.pos = positionAt(items, s.min);
          s.paint();
        }}
        onLostPointerCapture={() => sky().go(Math.round(sky().pos))}
        onKeyDown={(e) => {
          const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (!d) return;
          e.preventDefault();
          sky().stop();
          sky().go(Math.round(sky().pos) + d);
        }}
      ><span /></div>

      {items.map((it) => (
        <button
          key={it.id} data-id={it.id} className={`sky-node kind-${it.kind}${it.done ? " kept" : ""}`}
          aria-label={`${it.title}, ${clock(it.start)}${it.done ? ", done" : ""}. Left and right arrows move it by 15 minutes.`}
          onPointerDown={(e) => {
            if (e.button) return;
            hold.current = { x: e.clientX, on: false, start: it.start };
            spent.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => holdMove(e, it)}
          onPointerUp={(e) => holdEnd(e, it, true)}
          onPointerCancel={(e) => holdEnd(e, it, false)}
          onClick={() => { if (spent.current) { spent.current = false; return; } sky().stop(); sky().goTo(it.id); }}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" ? SNAP : e.key === "ArrowLeft" ? -SNAP : 0;
            if (!d) return;
            e.preventDefault();
            const start = clampStart(it.start + d);
            if (start !== it.start) moveTo(it, start);
          }}
        >
          <Icon name={it.done ? "star" : it.kind} size={25} /><b>{it.title}</b>
        </button>
      ))}

      <div
        className="sky-deck"
        onPointerDown={(e) => {
          if (e.button || !items.length) return;
          const s = sky();
          s.stop();
          s.dragged = false;
          s.swipe = { x: e.clientX, from: s.pos, t: performance.now(), moved: false, id: e.pointerId };
        }}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          // A swipe isn't a click, and a ticket at the side only comes forward.
          const t = (e.target as Element).closest<HTMLElement>(".tk"), s = sky();
          if (!s.dragged && (!t || t.classList.contains("on"))) return;
          e.preventDefault();
          e.stopPropagation();
          if (!s.dragged) s.goTo(t!.dataset.id!);
        }}
      >
        {items.length ? items.map((it) => {
          const img = picture?.(it) ?? it.img;
          const face = img ? <img src={img} alt="" draggable={false} /> : <Icon name={it.kind} size={86} />;
          return (
            <article key={it.id} data-id={it.id} className={`tk kind-${it.kind}`} aria-label={`${it.title}, ${clock(it.start)}`}>
              <div className={`tk-card${it.done ? " torn" : ""}`}>
                <div className="tk-up">
                  {it.href ? <Link href={it.href} className="tk-pic" aria-label={`Open ${it.title}`} draggable={false}>{face}</Link> : <div className="tk-pic">{face}</div>}
                  <div className="tk-time">
                    {clock(it.start).replace(":00", "")}
                    {onEdit && <button className="tk-edit" onClick={() => onEdit(it)} aria-label={`Edit ${it.title}`}><Pencil size={18} strokeWidth={2.2} aria-hidden /></button>}
                  </div>
                  <h3>{it.title}</h3>
                  <small>{note(it) || " "}</small>
                  {it.done && <span className="tk-kept">Kept</span>}
                </div>
                {!it.done ? (
                  // The keys keep these two apart: letting go of a torn stub must not press what replaced it.
                  <button
                    key="stub" className="tk-stub" aria-label={`Tear the stub: ${it.title} is done`}
                    onPointerDown={pullStart} onPointerMove={(e) => pullMove(e, it)} onPointerUp={pullEnd} onPointerCancel={pullEnd}
                    onClick={(e) => { if (spent.current) { spent.current = false; return; } sky().tear(e.currentTarget, it); }}
                  >
                    <ChevronDown size={20} strokeWidth={3} aria-hidden /> Tear when done
                  </button>
                ) : onReopen && (
                  <button key="again" className="tk-again" onClick={() => onReopen(it)} aria-label={`Not done yet: ${it.title}`}>
                    <Undo2 size={18} strokeWidth={2.2} aria-hidden /> Not done yet
                  </button>
                )}
              </div>
            </article>
          );
        }) : empty}
      </div>
    </section>
  );
}
