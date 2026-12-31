import type { IDomElement } from "./dom.ts";
import type { ICustomAttributes, IStyle } from "./facet-types.ts";
import { kindOf } from "./kinds.ts";
import { readStyles, splitPriority } from "./styles.ts";
import { assertObject, describe } from "./validation.ts";

/** Where values with a name are, and what they accept. */
interface INamedSource {
  /** What one is, for the message of an error. */
  readonly what: string;
  /** @throws {TypeError} If `name` can't be one. */
  readonly assertName: (name: unknown) => void;
  /** @throws {TypeError} If `value` can't be one. */
  readonly textOf: (name: string, value: unknown) => string;
  readonly read: (dom: IDomElement) => ReadonlyMap<string, string>;
  readonly write: (dom: IDomElement, name: string, value: string) => void;
  readonly erase: (dom: IDomElement, name: string) => void;
}

/** What `IStyle` and `ICustomAttributes` have in common, before their exact types. */
interface INamed {
  readonly set: (values: object) => void;
  readonly get: (name: string) => string;
  readonly getOrNone: (name: string) => string | undefined;
  readonly has: (name: string) => boolean;
  readonly getAll: () => Readonly<Record<string, string>>;
  readonly remove: (...names: readonly string[]) => void;
  readonly clear: () => void;
}

/** Whether `name` is that of an attribute that isn't one of HTML or ARIA. */
export const isCustomName = (name: unknown): name is string =>
  typeof name === "string" && /^(?!aria-)[a-z][^\s"'<>/=\0]*$/.test(name) && name.includes("-");

/** The text of an attribute that isn't one of HTML or ARIA. */
export function customTextOf(name: string, value: unknown): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  throw new TypeError(
    `The attribute ${name} must be a string, a number or a boolean, not ${describe(value)}`,
  );
}

const CUSTOM_ATTRIBUTES: INamedSource = {
  what: "attribute",
  assertName: (name) => {
    if (!isCustomName(name)) {
      throw new TypeError(
        `The name of an attribute of yours must be in lower case with a dash, and not start with "aria-", e.g. "data-task", not ${describe(name)}`,
      );
    }
  },
  textOf: customTextOf,
  read: (dom) =>
    new Map(
      Array.from(dom.getAttributeNames())
        .filter(isCustomName)
        .map((name) => [name, dom.getAttribute(name) as string]),
    ),
  write: (dom, name, value) => dom.setAttribute(name, value),
  erase: (dom, name) => dom.removeAttribute(name),
};

const STYLES: INamedSource = {
  what: "style",
  assertName: (name) => {
    if (typeof name !== "string" || !/^(?:--.+|-?[a-z][a-z-]*)$/.test(name)) {
      throw new TypeError(
        `The name of a style must be the one of CSS, e.g. "background-color", not ${describe(name)}`,
      );
    }
  },
  textOf: (name, value) => {
    if (typeof value === "string" && value !== "") return value;
    throw new TypeError(
      `The style ${name} must be a string that isn't empty, not ${describe(value)}`,
    );
  },
  // The attribute, and not what the browser made of it: `margin` stays one style.
  read: (dom) => readStyles(dom.getAttribute("style") ?? ""),
  write: (dom, name, value) => dom.style.setProperty(name, ...splitPriority(value)),
  erase: (dom, name) => dom.style.removeProperty(name),
};

function createNamed(dom: IDomElement, source: INamedSource): INamed {
  const { assertName, textOf, read, write, erase, what } = source;
  const getOrNone = (name: string): string | undefined => {
    assertName(name);
    return read(dom).get(name);
  };
  return Object.freeze({
    getOrNone,
    has: (name: string) => getOrNone(name) !== undefined,
    get: (name: string) => {
      const value = getOrNone(name);
      if (value !== undefined) return value;
      throw new Error(`This ${kindOf(dom)} has no ${what} ${describe(name)}`);
    },
    getAll: () => Object.fromEntries(read(dom)),
    set: (values: object) => {
      assertObject(`Each ${what}`, values);
      // All of them are checked before the first one is written.
      const texts = Object.entries(values)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => {
          assertName(name);
          return [name, textOf(name, value)] as const;
        });
      for (const [name, text] of texts) write(dom, name, text);
    },
    remove: (...names: readonly string[]) => {
      for (const name of names) assertName(name);
      for (const name of names) erase(dom, name);
    },
    clear: () => {
      for (const name of read(dom).keys()) erase(dom, name);
    },
  });
}

export const createStyle = (dom: IDomElement): IStyle => createNamed(dom, STYLES) as IStyle;

export const createCustomAttributes = (dom: IDomElement): ICustomAttributes =>
  createNamed(dom, CUSTOM_ATTRIBUTES) as ICustomAttributes;
