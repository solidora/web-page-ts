import type { IDomElement } from "@solidora/web-page";
import { missing } from "./gap.ts";

// Core's selectors always start with a kind: existing code also has "#tasks" or ".done > *".

/** Whether an element is wanted. `scope`: where the search started, for `:scope`. */
type Test = (dom: IDomElement, scope: IDomElement | undefined) => boolean;

/** What one element must be, and where the one before it in the selector is. */
interface IStep {
  readonly tests: Test[];
  readonly combinator: string;
}

const NAME = String.raw`(?!-?\d)(?:[\w-]|[^\x00-\x7F]|\\[0-9a-fA-F]{1,6}\s?|\\.)+`;
const TEXT = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'`;

/** Each part of a selector, in order. */
const PART = new RegExp(
  [
    String.raw`\s*(?<combinator>[>+~,])\s*|(?<space>\s+)`,
    `(?<tag>\\*|${NAME})`,
    `#(?<id>${NAME})`,
    String.raw`\.(?<class>${NAME})`,
    String.raw`\[\s*(?<attribute>${NAME})\s*(?:(?<operator>[~|^$*]?=)\s*(?<value>${TEXT}|${NAME})\s*)?\]`,
    String.raw`:not\((?<not>(?:[^()"']|${TEXT})+)\)`,
    String.raw`:(?<state>[a-z-]+)(?!\()`,
  ].join("|"),
  "ysu",
);

type Parts = Readonly<Record<string, string | undefined>>;

const unescape = (text: string): string =>
  text.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gis, (_, code: string | undefined, one: string) =>
    code === undefined ? one : String.fromCodePoint(Number.parseInt(code, 16)),
  );

const withoutQuotes = (text: string): string => unescape(text.replace(/^(["'])(.*)\1$/s, "$2"));

const wordsOf = (text: string): readonly string[] => text.split(/\s+/);

/** How each operator compares the value of an attribute with the wanted one. */
const COMPARISONS: Readonly<Record<string, (actual: string, wanted: string) => boolean>> = {
  "=": (actual, wanted) => actual === wanted,
  "~=": (actual, wanted) => wanted !== "" && wordsOf(actual).includes(wanted),
  "|=": (actual, wanted) => actual === wanted || actual.startsWith(`${wanted}-`),
  "^=": (actual, wanted) => wanted !== "" && actual.startsWith(wanted),
  "$=": (actual, wanted) => wanted !== "" && actual.endsWith(wanted),
  "*=": (actual, wanted) => wanted !== "" && actual.includes(wanted),
};

const siblingsOf = (dom: IDomElement): readonly IDomElement[] =>
  Array.from(dom.parentElement?.children ?? [dom]);

function isChecked(dom: IDomElement): boolean {
  if (dom.localName === "option") throw missing('The selector ":checked" on an <option>');
  const isBox = /^(checkbox|radio)$/i.test(dom.getAttribute("type") ?? "");
  return dom.localName === "input" && isBox && (dom as unknown as HTMLInputElement).checked;
}

/** The states that a selector can ask for, such as `:first-child`. */
const STATES: ReadonlyMap<string, Test> = new Map<string, Test>([
  ["checked", isChecked],
  ["first-child", (dom) => siblingsOf(dom)[0] === dom],
  ["last-child", (dom) => siblingsOf(dom).at(-1) === dom],
  ["scope", (dom, scope) => dom === scope],
]);

/** Makes the test of each kind of part. `undefined`: tests don't have it. */
const READERS: Readonly<Record<string, (text: string, parts: Parts) => Test | undefined>> = {
  tag(text) {
    const name = unescape(text).toLowerCase();
    return (dom) => name === "*" || dom.localName === name;
  },
  id(text) {
    const id = unescape(text);
    return (dom) => dom.getAttribute("id") === id;
  },
  class(text) {
    const name = unescape(text);
    return (dom) => wordsOf(dom.getAttribute("class") ?? "").includes(name);
  },
  attribute(text, { operator, value }) {
    const name = unescape(text).toLowerCase();
    if (operator === undefined) return (dom) => dom.getAttribute(name) !== null;
    const wanted = withoutQuotes(value!);
    return (dom) => {
      const actual = dom.getAttribute(name);
      return actual !== null && COMPARISONS[operator](actual, wanted);
    };
  },
  not(text) {
    const isAny = readSelector(text);
    return (dom, scope) => !isAny(dom, scope);
  },
  state: (name) => STATES.get(name),
};

/** Where the elements that a combinator speaks of are, from the nearest one. */
function* ancestorsOf(dom: IDomElement): Iterable<IDomElement> {
  for (let one = dom.parentElement; one !== null; one = one.parentElement) yield one;
}

const previousOf = (dom: IDomElement): readonly IDomElement[] => {
  const siblings = siblingsOf(dom);
  return siblings.slice(0, siblings.indexOf(dom)).reverse();
};

const COMBINATORS: Readonly<Record<string, (dom: IDomElement) => Iterable<IDomElement>>> = {
  " ": ancestorsOf,
  ">": ({ parentElement }) => (parentElement === null ? [] : [parentElement]),
  "+": (dom) => previousOf(dom).slice(0, 1),
  "~": previousOf,
};

/** Whether `dom` is what the last of `steps` says, and has the others around it. */
function isAtTheEndOf(
  steps: readonly IStep[],
  dom: IDomElement,
  scope: IDomElement | undefined,
): boolean {
  const { tests, combinator } = steps[steps.length - 1];
  if (!tests.every((test) => test(dom, scope))) return false;
  const others = steps.slice(0, -1);
  if (others.length === 0) return true;
  return Array.from(COMBINATORS[combinator](dom)).some((one) => isAtTheEndOf(others, one, scope));
}

/** The parts of a selector, or none from the first one that tests don't have. */
function* partsOf(selector: string): Iterable<Parts> {
  const text = selector.trim();
  PART.lastIndex = 0;
  for (let end = 0; end < text.length; end = PART.lastIndex) {
    PART.lastIndex = end;
    const groups = PART.exec(text)?.groups;
    if (groups === undefined) throw missing(`The selector ${JSON.stringify(selector)}`);
    const { lastIndex } = PART;
    yield groups;
    // Another selector may have been read since.
    PART.lastIndex = lastIndex;
  }
}

/** Collects the steps of each selector of a list. */
class SelectorList {
  readonly #lists: IStep[][] = [[{ tests: [], combinator: "" }]];

  add(parts: Parts): boolean {
    const [name, text] = Object.entries(parts).find(([, one]) => one !== undefined)!;
    if (name === "combinator" || name === "space") return this.#next(text!.trim());
    const test = READERS[name](text!, parts);
    if (test !== undefined) this.#lists.at(-1)!.at(-1)!.tests.push(test);
    return test !== undefined;
  }

  /** Whether there was something before `combinator`. */
  #next(combinator: string): boolean {
    const isComplete = this.isComplete;
    const step: IStep = { tests: [], combinator: combinator || " " };
    if (combinator === ",") this.#lists.push([step]);
    else this.#lists.at(-1)!.push(step);
    return isComplete;
  }

  /** Whether there is something after the last combinator. */
  get isComplete(): boolean {
    return this.#lists.at(-1)!.at(-1)!.tests.length > 0;
  }

  readonly test: Test = (dom, scope) =>
    this.#lists.some((steps) => isAtTheEndOf(steps, dom, scope));
}

/**
 * Reads a selector.
 * @throws {Error} If it is wrong, or has something that tests don't have.
 */
export function readSelector(selector: string): Test {
  const list = new SelectorList();
  const isRead = Array.from(partsOf(selector)).every((parts) => list.add(parts));
  if (!isRead || !list.isComplete) throw missing(`The selector ${JSON.stringify(selector)}`);
  return list.test;
}
