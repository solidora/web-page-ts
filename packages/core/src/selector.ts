import { ancestryOf } from "./ancestry.ts";
import { readClasses } from "./class-list.ts";
import type { IDomElement } from "./dom.ts";
import { isKind, kindOf } from "./kinds.ts";
import type { ElementKind, IElementFilter } from "./types.ts";
import { assertClassName, assertName, assertObject, assertString, describe } from "./validation.ts";

/** An attribute that an element must have, with this value unless it is `undefined`. */
interface IAttributeTest {
  readonly name: string;
  readonly value: string | undefined;
}

/** One part of a selector, e.g. `li#first.done[title]`. */
interface ISelectorPart {
  readonly kind: ElementKind;
  readonly id: string | undefined;
  readonly classes: readonly string[];
  readonly attributes: readonly IAttributeTest[];
  /** Whether it is directly inside the part before, and not only somewhere inside. */
  readonly isChild: boolean;
}

/** The parts of a selector: at least one, and the last one is what it finds. */
export type SelectorParts = readonly [...ISelectorPart[], ISelectorPart];

// Any character but spaces, control characters and ASCII punctuation, where "-" and "_" are fine.
const LETTER = String.raw`[^\s\0-,./:-@[-^\x60{-\x7f]`;
// As in CSS, it can't start with a digit, even after "-", nor be only "-".
const NAME = `(?!-?\\d|-(?!${LETTER}))${LETTER}+`;
const ATTRIBUTE = String.raw`\[(${NAME})(?:="([^"\\\0\n\f\r]*)")?\]`;
const ATTRIBUTES = `(?:${ATTRIBUTE.replaceAll(/\((?!\?)/g, "(?:")})*`;
const PART = String.raw`([a-z][a-z\d]*)(?:#(${NAME}))?((?:\.${NAME})*)(${ATTRIBUTES})`;

const SELECTORS = new RegExp(`^${PART}(?:(?:,| >)? ${PART})*$`);
const EACH_PART = new RegExp(`(,| >)? ?${PART}`, "g");
const EACH_ATTRIBUTE = new RegExp(ATTRIBUTE, "g");

/** @throws {TypeError} If `kind` is not one of ours. */
export function assertKind(kind: unknown): asserts kind is ElementKind {
  if (!isKind(kind)) throw new TypeError(`There is no kind of element ${describe(kind)}`);
}

const readAttributes = (attributes: string): readonly IAttributeTest[] =>
  Array.from(attributes.matchAll(EACH_ATTRIBUTE), ([, name, value]) => ({ name, value }));

/**
 * Reads one or several selectors, e.g. `"ul#tasks > li.done, li[title]"`.
 * @throws {TypeError} If it is something else, or has an unknown kind.
 */
export function readSelectors(selectors: unknown): readonly SelectorParts[] {
  if (typeof selectors !== "string" || !SELECTORS.test(selectors)) {
    throw new TypeError(
      `A selector must be made of kinds, ids, classes and attributes, e.g. "ul#tasks > li.done", not ${describe(selectors)}`,
    );
  }
  const all: ISelectorPart[][] = [[]];
  for (const [, before, kind, id, classes, attributes] of selectors.matchAll(EACH_PART)) {
    assertKind(kind);
    if (before === ",") all.push([]);
    all[all.length - 1].push({
      kind,
      id,
      classes: classes.split(".").slice(1),
      attributes: readAttributes(attributes),
      isChild: before === " >",
    });
  }
  return all as [...ISelectorPart[], ISelectorPart][];
}

/**
 * Reads a kind and an id, e.g. `"input#name"`.
 * @throws {TypeError} If it is something else, even another selector.
 */
export function readIdSelector(selector: unknown): readonly [kind: ElementKind, id: string] {
  const [{ kind, id, classes, attributes }, ...others] = readSelectors(selector).flat();
  if (id === undefined || classes.length + attributes.length + others.length > 0) {
    throw new TypeError(
      `getElement() takes one kind and one id, e.g. "input#name", not ${describe(selector)}`,
    );
  }
  return [kind, id];
}

function readAttributeFilter([name, value]: [string, string | true]): IAttributeTest {
  assertName("The name of an attribute", name);
  if (value === true) return { name, value: undefined };
  assertString(`The attribute ${name}`, value);
  return { name, value };
}

/**
 * Reads a kind and what its elements must have, as a selector with one part.
 * @throws {TypeError} If the kind is unknown, or a class or an attribute is wrong.
 */
export function readFilter(kind: unknown, filter: IElementFilter): SelectorParts {
  assertKind(kind);
  assertObject("The filter", filter);
  const { classNames = [], attributes = {} } = filter;
  classNames.forEach(assertClassName);
  return [
    {
      kind,
      id: undefined,
      classes: classNames,
      attributes: Object.entries(attributes).map(readAttributeFilter),
      isChild: false,
    },
  ];
}

function hasClasses(dom: IDomElement, classes: readonly string[]): boolean {
  if (classes.length === 0) return true;
  const actual = readClasses(dom);
  return classes.every((name) => actual.has(name));
}

function hasAttribute(dom: IDomElement, { name, value }: IAttributeTest): boolean {
  const actual = dom.getAttribute(name);
  return value === undefined ? actual !== null : actual === value;
}

const isPart = (dom: IDomElement, { kind, id, classes, attributes }: ISelectorPart): boolean =>
  kindOf(dom) === kind &&
  (id === undefined || dom.getAttribute("id") === id) &&
  hasClasses(dom, classes) &&
  attributes.every((attribute) => hasAttribute(dom, attribute));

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
