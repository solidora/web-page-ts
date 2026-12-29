import { ancestryOf } from "./ancestry.ts";
import { readClasses } from "./class-list.ts";
import type { IDomElement } from "./dom.ts";
import { readAttribute } from "./held-attributes.ts";
import { INPUT_TYPES, isInputType } from "./input-types.ts";
import { isKind, kindOf, tagNameOf } from "./kinds.ts";
import type { ElementKind, IElementFilter } from "./types.ts";
import { assertClassName, assertName, assertObject, assertString, describe } from "./validation.ts";

/** An attribute that an element must have, with this value unless it is `undefined`. */
interface IAttributeTest {
  readonly name: string;
  /** What comes before "=": nothing when it is the whole value. */
  readonly operator: string;
  readonly value: string | undefined;
}

/** One part of a selector, e.g. `li#first.done[title]`. */
interface ISelectorPart {
  readonly kind: ElementKind;
  readonly id: string | undefined;
  readonly classes: readonly string[];
  readonly attributes: readonly IAttributeTest[];
  /** What `:not()` takes: the element has none of it. */
  readonly excludedClasses: readonly string[];
  readonly excludedAttributes: readonly IAttributeTest[];
  /** Whether it is directly inside the part before, and not only somewhere inside. */
  readonly isChild: boolean;
}

/** The parts of a selector: at least one, and the last one is what it finds. */
export type SelectorParts = readonly [...ISelectorPart[], ISelectorPart];

// Any character but spaces, control characters and ASCII punctuation, where "-" and "_" are fine.
const LETTER = String.raw`[^\s\0-,./:-@[-^\x60{-\x7f]`;
// As in CSS, it can't start with a digit, even after "-", nor be only "-".
const NAME = `(?!-?\\d|-(?!${LETTER}))${LETTER}+`;
const ATTRIBUTE = String.raw`\[(${NAME})(?:([$*^]?)=(?:"([^"\\\0\n\f\r]*)"|'([^'\\\0\n\f\r]*)'))?\]`;
/** The same, but it gives nothing back. */
const ANY_ATTRIBUTE = ATTRIBUTE.replaceAll(/\((?!\?)/g, "(?:");
const EXCLUSION = String.raw`:not\((?:\.(${NAME})|(${ANY_ATTRIBUTE}))\)`;
const ANY_EXCLUSION = String.raw`:not\((?:\.${NAME}|${ANY_ATTRIBUTE})\)`;
const PART = String.raw`([a-z][a-z\d]*)(?:#(${NAME}))?((?:\.${NAME})*)((?:${ANY_ATTRIBUTE})*)((?:${ANY_EXCLUSION})*)`;

const SELECTORS = new RegExp(`^${PART}(?:(?:,| >)? ${PART})*$`);
const EACH_PART = new RegExp(`(,| >)? ?${PART}`, "g");
const EACH_ATTRIBUTE = new RegExp(ATTRIBUTE, "g");
const EACH_EXCLUSION = new RegExp(EXCLUSION, "g");

/** @throws {TypeError} If `kind` is not one of ours. */
export function assertKind(kind: unknown): asserts kind is ElementKind {
  if (!isKind(kind)) throw new TypeError(`There is no kind of element ${describe(kind)}`);
}

const readAttributes = (attributes: string): readonly IAttributeTest[] =>
  Array.from(
    attributes.matchAll(EACH_ATTRIBUTE),
    ([, name, operator, doubleQuoted, value = doubleQuoted]) => {
      if (name === "type" && operator === "" && /^(?:checkbox|radio)$/.test(value)) {
        throw new TypeError(`Use the kind ${describe(value)}, not the attribute type`);
      }
      return { name, operator, value };
    },
  );

type Exclusions = Pick<ISelectorPart, "excludedClasses" | "excludedAttributes">;

function readExclusions(exclusions: string): Exclusions {
  const all = Array.from(exclusions.matchAll(EACH_EXCLUSION));
  return {
    excludedClasses: all.flatMap(([, name]) => name ?? []),
    excludedAttributes: all.flatMap(([, , attribute]) => readAttributes(attribute ?? "")),
  };
}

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
  for (const [, before, kind, id, classes, attributes, exclusions] of selectors.matchAll(
    EACH_PART,
  )) {
    assertKind(kind);
    if (before === ",") all.push([]);
    all[all.length - 1].push({
      kind,
      id,
      classes: classes.split(".").slice(1),
      attributes: readAttributes(attributes),
      ...readExclusions(exclusions),
      isChild: before === " >",
    });
  }
  return all as [...ISelectorPart[], ISelectorPart][];
}

const ID_SELECTOR = new RegExp(
  String.raw`^(?:[a-z\d]+#${NAME}|input#${NAME}\[type=["'](${INPUT_TYPES.join("|")})["']\])$`,
);

/**
 * Reads a kind and an id, e.g. `"input#name"`, or with the type of an input, e.g.
 * `"input#age[type='number']"`.
 * @throws {TypeError} If it is something else, even another selector.
 */
export function readIdSelector(selector: unknown): readonly [...KindAndType, id: string] {
  const [[{ kind, id }]] = readSelectors(selector);
  const match = ID_SELECTOR.exec(selector as string);
  if (match === null) {
    throw new TypeError(
      `getElement() takes one kind and one id, e.g. "input#name", not ${describe(selector)}`,
    );
  }
  return [kind, match[1], id as string];
}

/** A kind, and the type of its input if it has one. */
export type KindAndType = readonly [kind: ElementKind, type: string | undefined];

/**
 * Reads the kind of a new element, e.g. `"li"` or `"input[type='number']"`.
 * @throws {TypeError} If it is unknown.
 */
export function readNewKind(kind: unknown): KindAndType {
  const [, , type] = /^input\[type=(["'])(.*)\1\]$/.exec(String(kind)) ?? [];
  if (isInputType(type)) return ["input", type];
  assertKind(kind);
  return [kind, tagNameOf(kind) === kind ? undefined : kind];
}

function readAttributeFilter([name, value]: [string, string | true]): IAttributeTest {
  assertName("The name of an attribute", name);
  if (value === true) return { name, operator: "", value: undefined };
  assertString(`The attribute ${name}`, value);
  return { name, operator: "", value };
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
      excludedClasses: [],
      excludedAttributes: [],
      isChild: false,
    },
  ];
}

function hasClasses(dom: IDomElement, classes: readonly string[]): boolean {
  if (classes.length === 0) return true;
  const actual = readClasses(dom);
  return classes.every((name) => actual.has(name));
}

function isPartOf(actual: string, operator: string, part: string): boolean {
  if (operator === "^") return actual.startsWith(part);
  return operator === "$" ? actual.endsWith(part) : actual.includes(part);
}

function hasAttribute(dom: IDomElement, { name, operator, value }: IAttributeTest): boolean {
  const actual = readAttribute(dom, name);
  if (actual === null || value === undefined) return actual !== null;
  // As in CSS, nothing is a part of no value.
  return operator === "" ? actual === value : value !== "" && isPartOf(actual, operator, value);
}

const hasAllOf = (dom: IDomElement, { classes, attributes }: ISelectorPart): boolean =>
  hasClasses(dom, classes) && attributes.every((attribute) => hasAttribute(dom, attribute));

function hasNoneOf(dom: IDomElement, { excludedClasses, excludedAttributes }: Exclusions): boolean {
  return !(
    excludedClasses.some((name) => hasClasses(dom, [name])) ||
    excludedAttributes.some((attribute) => hasAttribute(dom, attribute))
  );
}

const isPart = (dom: IDomElement, part: ISelectorPart): boolean =>
  kindOf(dom) === part.kind &&
  (part.id === undefined || readAttribute(dom, "id") === part.id) &&
  hasAllOf(dom, part) &&
  hasNoneOf(dom, part);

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
