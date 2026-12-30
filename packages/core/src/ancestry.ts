import type { IDomElement } from "./dom.ts";

export const isElement = (node: unknown): node is IDomElement =>
  typeof (node as Partial<IDomElement> | null)?.localName === "string";

/** `from` and its parents, up to the page. */
export function* ancestryOf(from: IDomElement): Generator<IDomElement, void, undefined> {
  for (let dom: IDomElement | null = from; dom !== null; dom = dom.parentElement) yield dom;
}
