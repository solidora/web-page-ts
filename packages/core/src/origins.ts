import type { IDomDocument, IDomElement } from "./dom.ts";

/** Where one of our elements comes from. */
export interface IOrigin {
  readonly dom: IDomElement;
  readonly document: IDomDocument;
}

/** The DOM's element of each of ours, and its document. */
export const origins: WeakMap<object, IOrigin> = new WeakMap<object, IOrigin>();
