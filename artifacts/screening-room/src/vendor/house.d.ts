export const HL: {
  inject(root: Document): void;
  mk(tag: string, attrs: Record<string, string>, parent: Element): SVGSVGElement;
};
export function mountHouse(
  parts: { stage: HTMLElement; svg: SVGSVGElement; read: { textContent: string | null } },
  stagger: number,
): { set(v: number): void; destroy(): void };
