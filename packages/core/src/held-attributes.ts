import { ancestryOf } from "./ancestry.ts";
import type { IDomElement } from "./dom.ts";

/** The attributes of an element, by name. `null`: it has none. */
type Attributes = Map<string, string | null>;

/**
 * What the elements of a version that isn't visible say, but not to the page: their ids, and the
 * fields that they would add to the forms and to the groups of radio buttons of the page.
 */
const held = new WeakMap<IDomElement, Attributes>();
/** For each of these versions, which of its elements have some. */
const heldIn = new WeakMap<IDomElement, Set<IDomElement>>();
/** Whether there was ever one: most pages never have any. */
let isUsed = false;

const HELD_NAMES: ReadonlySet<string> = new Set(["id", "form", "name"]);
/** Finds what has some of these attributes, or needs one. */
const HOLDERS = "[id], [name], input, select, textarea";
const FIELDS: ReadonlySet<string> = new Set(["input", "select", "textarea"]);

/** What a browser finds faster than our code. */
interface ISearchable extends IDomElement {
  querySelectorAll(selector: string): ArrayLike<IDomElement>;
}

/** `root` and all that it contains, in page order. */
export const allIn = <TDom extends IDomElement>(root: TDom): readonly TDom[] => [
  root,
  // Those of a document are all of its own class.
  ...(Array.from(root.getElementsByTagName("*")) as TDom[]),
];

function write(dom: IDomElement, name: string, value: string | null): void {
  if (value === null) dom.removeAttribute(name);
  else dom.setAttribute(name, value);
}

/** The attribute `name` of `dom`, even when the page can't see it yet. */
export function readAttribute(dom: IDomElement, name: string): string | null {
  const own = isUsed ? held.get(dom)?.get(name.toLowerCase()) : undefined;
  return own === undefined ? dom.getAttribute(name) : own;
}

/** The version that isn't visible with `dom` in it, if any. */
function findHolders(dom: IDomElement): Set<IDomElement> | undefined {
  for (const one of ancestryOf(dom)) if (heldIn.has(one)) return heldIn.get(one);
  return undefined;
}

/** Moves the attributes of `dom` from the page to here. */
function hold(dom: IDomElement, holders: Set<IDomElement>): Attributes {
  const known = held.get(dom);
  if (known !== undefined) return known;
  const own: Attributes = new Map();
  for (const name of HELD_NAMES) {
    const value = dom.getAttribute(name);
    own.set(name, value);
    if (value !== null) dom.removeAttribute(name);
  }
  // No form has this id: the field is in none, not even in the one around it.
  if (FIELDS.has(dom.localName)) dom.setAttribute("form", "");
  held.set(dom, own);
  holders.add(dom);
  return own;
}

function holdAll(root: IDomElement, holders: Set<IDomElement>): void {
  hold(root, holders);
  const inside = (root as ISearchable).querySelectorAll(HOLDERS);
  for (const dom of Array.from(inside)) hold(dom, holders);
}

/** Sets the attribute `name` of `dom`, or removes it with `null`. The page may see it only later. */
export function writeAttribute(dom: IDomElement, name: string, value: string | null): void {
  const lowerCased = name.toLowerCase();
  const holders = isUsed && HELD_NAMES.has(lowerCased) ? findHolders(dom) : undefined;
  if (holders === undefined) write(dom, name, value);
  else hold(dom, holders).set(lowerCased, value);
}

/** Keeps the ids and the fields of the version `root` from the page. */
export function holdAttributes(root: IDomElement): void {
  isUsed = true;
  const holders = new Set<IDomElement>();
  heldIn.set(root, holders);
  holdAll(root, holders);
}

function release(dom: IDomElement): void {
  const own = held.get(dom);
  if (own === undefined) return;
  held.delete(dom);
  for (const [name, value] of own) if (value !== dom.getAttribute(name)) write(dom, name, value);
}

/** Gives the ids and the fields of `root` to the page. */
export function releaseAttributes(root: IDomElement): void {
  if (!isUsed) return;
  (heldIn.get(root) ?? allIn(root)).forEach(release);
  heldIn.delete(root);
}

/** Holds or releases those of `dom`, as `parent` needs it. */
export function moveAttributes(dom: IDomElement, parent: IDomElement): void {
  const holders = isUsed ? findHolders(parent) : undefined;
  if (holders === undefined) releaseAttributes(dom);
  else holdAll(dom, holders);
}
