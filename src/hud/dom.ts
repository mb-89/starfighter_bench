// dom.ts — the HUD's two habits, in one place: build DOM tersely, and never
// touch it unless the value actually changed.
//
// Every instrument writes through these "writers". Each one remembers what it
// last put on screen (as a number wherever it can, so nothing is even formatted
// until it differs), which makes "one DOM write per real change" a property of
// the whole overlay instead of a discipline each file has to remember.

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) node.setAttribute(k, String(attrs[k]));
  return node;
}

type Styled = HTMLElement | SVGElement;

/** textContent. */
export function textWriter(node: Element): (v: string) => void {
  let cur = node.textContent ?? "";
  return (v) => {
    if (v === cur) return;
    cur = v;
    node.textContent = v;
  };
}

/** A number shown through `format`; it is only formatted when it moves by a whole `step`. */
export function numberWriter(node: Element, format: (n: number) => string, step = 1): (v: number) => void {
  let cur = NaN;
  return (v) => {
    const q = Math.round(v / step);
    if (q === cur) return;
    cur = q;
    node.textContent = format(q * step);
  };
}

/** One class, on or off. */
export function classWriter(node: Element, cls: string): (on: boolean) => void {
  let cur = node.classList.contains(cls);
  return (on) => {
    if (on === cur) return;
    cur = on;
    node.classList.toggle(cls, on);
  };
}

/** An attribute — the stylesheets key every state and colour off `data-*`. */
export function attrWriter(node: Element, name: string): (v: string) => void {
  let cur = node.getAttribute(name) ?? "";
  return (v) => {
    if (v === cur) return;
    cur = v;
    node.setAttribute(name, v);
  };
}

/** Present or not (the `hidden` attribute: no box, no paint). */
export function shownWriter(node: HTMLElement | SVGElement, shown = true): (on: boolean) => void {
  let cur = shown;
  if (!shown) node.setAttribute("hidden", "");
  return (on) => {
    if (on === cur) return;
    cur = on;
    if (on) node.removeAttribute("hidden");
    else node.setAttribute("hidden", "");
  };
}

/** A gauge fill: scale along one axis, 0..1, in steps too fine to see. */
export function scaleWriter(node: Styled, axis: "X" | "Y" = "X", steps = 600): (v: number) => void {
  let cur = -1;
  return (v) => {
    const q = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * steps);
    if (q === cur) return;
    cur = q;
    node.style.transform = `scale${axis}(${q / steps})`;
  };
}

/** Opacity 0..1 in hundredths. */
export function opacityWriter(node: Styled): (v: number) => void {
  let cur = -1;
  return (v) => {
    const q = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 100);
    if (q === cur) return;
    cur = q;
    node.style.opacity = String(q / 100);
  };
}

/** Where an element sits: translate (tenths of a pixel) and, optionally, scale and rotation. */
export function placeWriter(node: Styled): (x: number, y: number, scale?: number, deg?: number) => void {
  let cx = NaN, cy = NaN, cs = NaN, cd = NaN;
  return (x, y, scale = 1, deg = 0) => {
    const qx = Math.round(x * 10), qy = Math.round(y * 10), qs = Math.round(scale * 500), qd = Math.round(deg * 10);
    if (qx === cx && qy === cy && qs === cs && qd === cd) return;
    cx = qx; cy = qy; cs = qs; cd = qd;
    let t = `translate3d(${qx / 10}px,${qy / 10}px,0)`;
    if (qs !== 500) t += ` scale(${qs / 500})`;
    if (qd !== 0) t += ` rotate(${qd / 10}deg)`;
    node.style.transform = t;
  };
}

/** Slide an element along x by a fraction (0..1) of its own width: a caret on a scale. */
export function slideWriter(node: Styled): (v: number) => void {
  let cur = -1;
  return (v) => {
    const q = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 500);
    if (q === cur) return;
    cur = q;
    node.style.transform = `translateX(${q / 5}%)`;
  };
}

/** A square element's side in whole pixels. */
export function sizeWriter(node: Styled): (px: number) => void {
  let cur = -1;
  return (px) => {
    const q = Math.round(px);
    if (q === cur) return;
    cur = q;
    node.style.width = node.style.height = q + "px";
  };
}

/** A custom property, for the few values a stylesheet has to compute with. */
export function varWriter(node: Styled, name: string): (v: string) => void {
  let cur = "";
  return (v) => {
    if (v === cur) return;
    cur = v;
    node.style.setProperty(name, v);
  };
}
