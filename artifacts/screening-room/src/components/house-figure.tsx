// The empty house on the signed-out page. The seat under the pointer folds
// down and its neighbours begin to follow. Drawn with the Hairline engine.
import { useEffect, useRef } from "react";
import { HL, mountHouse } from "@/vendor/house.js";

export default function HouseFigure() {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    HL.inject(document);
    const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, el);
    const fig = mountHouse({ stage: el, svg, read: { textContent: null } }, 40);
    return () => { fig.destroy(); svg.remove(); };
  }, []);
  return (
    <div
      ref={stage} className="house" data-hairline="house" data-hairline-theme="dark" role="img"
      aria-label="Three rows of empty cinema seats, one folded down"
    />
  );
}
