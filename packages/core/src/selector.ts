import { ancestryOf } from "./ancestry.ts";
import { readClasses } from "./class-list.ts";
import type { IDomElement } from "./dom.ts";
import { isKind, kindOf } from "./kinds.ts";
import type { ElementKind } from "./types.ts";
import { describe } from "./validation.ts";

/** One part of a selector, e.g. `li#first.done`. */
export interface ISelectorPart {
  readonly kind: ElementKind;
  readonly id: string | undefined;
  readonly classes: readonly string[];
  /** Whether it is directly inside the part before, and not only somewhere inside. */
  readonly isChild: boolean;
}

/** The parts of a selector: at least one, and the last one is what it finds. */
export type SelectorParts = readonly [...ISelectorPart[], ISelectorPart];

// Any character but spaces, control characters and ASCII punctuation, where "-" and "_" are fine.
// As in CSS, it can't start with a digit, even after "-", nor be only "-".
const NAME = String.raw`(?!-?\d|-(?:[ .]|$))[^\s\0-,./:-@[-^\x60{-\x7f]+`;
const PART = String.raw`([a-z][a-z\d]*)(?:#(${NAME}))?((?:\.${NAME})*)`;
const SELECTOR = new RegExp(`^${PART}(?: (?:> )?${PART})*$`);

/** @throws {TypeError} If `kind` is not one of ours. */
export function assertKind(kind: unknown): asserts kind is ElementKind {
  if (!isKind(kind)) throw new TypeError(`There is no kind of element ${describe(kind)}`);
}

/**
 * Reads a selector, e.g. `"ul#tasks > li.done"`.
 * @throws {TypeError} If it is not one, or has an unknown kind.
 */
export function readSelector(selector: unknown): SelectorParts {
  if (typeof selector !== "string" || !SELECTOR.test(selector)) {
    throw new TypeError(
      `A selector must be made of kinds, ids and classes, e.g. "ul#tasks > li.done", not ${describe(selector)}`,
    );
  }
  const found = selector.matchAll(new RegExp(`(> )?${PART}`, "g"));
  const parts = Array.from(found, ([, child, kind, id, classes]): ISelectorPart => {
    assertKind(kind);
    return { kind, id, classes: classes.split(".").slice(1), isChild: child !== undefined };
  });
  return parts as [...ISelectorPart[], ISelectorPart];
}

/**
 * Reads a kind and an id, e.g. `"input#name"`.
 * @throws {TypeError} If it is something else, even another selector.
 */
export function readIdSelector(selector: unknown): readonly [kind: ElementKind, id: string] {
  const [{ kind, id, classes }, ...others] = readSelector(selector);
  if (id === undefined || classes.length + others.length > 0) {
    throw new TypeError(
      `getElement() takes one kind and one id, e.g. "input#name", not ${describe(selector)}`,
    );
  }
  return [kind, id];
}

function isPart(dom: IDomElement, { kind, id, classes }: ISelectorPart): boolean {
  if (kindOf(dom) !== kind) return false;
  if (id !== undefined && dom.getAttribute("id") !== id) return false;
  if (classes.length === 0) return true;
  const actual = readClasses(dom);
  return classes.every((name) => actual.has(name));
}

/** Whether a selector finds `dom`. As in the DOM, all the parents count, up to the page. */
export function isSelected(dom: IDomElement, parts: readonly ISelectorPart[]): boolean {
  const last = parts[parts.length - 1];
  if (!isPart(dom, last)) return false;
  const others = parts.slice(0, -1);
  if (others.length === 0) return true;
  const [, ...parents] = ancestryOf(dom);
  return (last.isChild ? parents.slice(0, 1) : parents).some((parent) =>
    isSelected(parent, others),
  );
}
