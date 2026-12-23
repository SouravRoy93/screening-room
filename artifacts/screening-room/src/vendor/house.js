/**
 * House: three stepped rows of empty cinema seats, cushions folded up. The seat
 * under the pointer folds down, its neighbours half follow, staggered outwards
 * from it. At rest one seat is already down: yours.
 */
import HL from "./hairline-kernel.js";

const {
  Cam, clamp, facing, fit, hull, open, poly, prism, proj, rad, ringAt, rings, rrect, run,
  tdone, tset, tval, tween, disposer, mk, pointer, put, reflect, register, solid,
} = HL;

const ROWS = 3, SEATS = 5, PX = 23, PY = 31, STEP = 11, W = 17, H = 27, L = 14.5, T = 3.4;
const UP = 80, DOWN = 2, HINGE = 9, HOME = [1, 3];
const X0 = -7, X1 = SEATS * PX + 1;

/** Cushion of a seat at (x, y, z), hinged at the foot of its back, `th` degrees up from flat. */
function cushion(P, x, y, z, th) {
  const s = Math.sin(rad(th)), c = Math.cos(rad(th)), y0 = y + 4.2, z0 = z + HINGE;
  const top = (q) => P(x + q.u, y0 + q.v * c, z0 + q.v * s);
  const under = (q) => P(x + q.u, y0 + q.v * c + T * s, z0 + q.v * s - T * c);
  const ring = rrect(0, 0, W, L, 3, 5), inner = rrect(1.6, 1.6, W - 1.6, L - 1.6, 1.8, 5);
  return {
    sil: poly(hull(ring.map(top).concat(ring.map(under)))),
    crease: poly(inner.map(th < 39 ? top : under)),
  };
}

export function mountHouse({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;
  const C = Cam(45, 0.5, 1.62);
  const floor = (r) => (ROWS - 1 - r) * STEP;
  fit(C, [[X0, -5, 0], [X1, -5, floor(0) + H], [X0, -5, floor(0) + H], [X1, ROWS * PY - 4, 0], [X0, ROWS * PY - 4, 0]], 200, 162);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const foot = rrect(X0, -5, X1, ROWS * PY - 4, 4, 6);
  reflect(svg, g, P, front, foot, 0, 14);

  const seats = [];
  for (let r = 0; r < ROWS; r++) {
    const z = floor(r), y = r * PY;
    // the tier this row stands on
    const [a, b] = rings(X0, y - 5, X1, y + PY - 4 - (r < ROWS - 1 ? 1 : 0), 3, 1.6);
    put(solid(g), prism(P, front, a, b, -5, z));
    for (let i = 0; i < SEATS; i++) {
      const x = i * PX;
      const arm = (ax) => {
        const [o, n] = rings(ax, y + 2, ax + 3, y + 14, 1.4, 0.7);
        put(solid(g), prism(P, front, o, n, z, z + 14));
      };
      const [o, n] = rings(x, y, x + W, y + 4.4, 2.1, 0.9);
      const back = solid(g);
      put(back, prism(P, front, o, n, z + 6, z + H));
      if (i === 0) arm(x - 4.5);
      const seat = solid(g);
      arm(x + W + 1.5);
      const home = r === HOME[0] && i === HOME[1];
      seats.push({ r, i, x, y, z, back, seat, th: tween(home ? DOWN : UP), home, last: null, mid: P(x + W / 2, y + 5, z + H * 0.62) });
    }
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (const s of seats) {
      const th = tval(s.th, now);
      if (th !== s.last) { put(s.seat, cushion(P, s.x, s.y, s.z, th)); s.last = th; }
      if (!tdone(s.th, now)) moving = true;
    }
    return moving;
  });
  bag.add(B.unregister);

  /** The seat whose rest centre is nearest the point, or null when the pointer is off the house. */
  function hit([px, py]) {
    let best = null, d = 26;
    for (const s of seats) {
      const e = Math.hypot(s.mid[0] - px, (s.mid[1] - py) * 1.15);
      if (e < d) { d = e; best = s; }
    }
    return best;
  }

  let act = null;
  const light = (s, on) => { s.seat.sil.classList.toggle("hi", on); };
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a || act;
    act = a;
    for (const s of seats) {
      const d = Math.hypot(s.i - from.i, (s.r - from.r) * 1.3);
      const goal = !a ? (s.home ? DOWN : UP) : s === a ? DOWN : clamp(UP - 46 / (d * d), 34, UP);
      tset(s.th, goal, now, d * stag);
      light(s, a ? s === a : s.home);
    }
    read.textContent = a ? "row " + "ABC"[a.r] + ", seat " + (a.i + 1) : "rest";
    B.wake();
  }
  for (const s of seats) light(s, s.home);

  bag.add(pointer(stage, { move: (p) => choose(hit(p)), leave: () => choose(null) }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { stag = v; }, destroy: bag.dispose };
}

export { HL };
