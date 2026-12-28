import type { IDomElement } from "./dom.ts";

/** `from` and its parents, up to the page. */
export function* ancestryOf(from: IDomElement): Generator<IDomElement, void, undefined> {
  for (let dom: IDomElement | null = from; dom !== null; dom = dom.parentElement) yield dom;
}
