import type { IDomElement, IDomStyle } from "@solidora/web-page";
import { missing } from "./gap.ts";

// `style` and `dataset`: any name is one of their members.

const toKebab = (name: string): string =>
  name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const toCamel = (name: string): string =>
  name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** The CSS name of a member of `style`: "max-width" for `maxWidth`. */
function cssNameOf(member: string): string {
  if (member === "cssFloat") return "float";
  const name = toKebab(member);
  return /^(webkit|moz|ms)-/.test(name) ? `-${name}` : name;
}

/** What `style` has besides the names of the styles. */
class StyleMethods implements Pick<
  CSSStyleDeclaration,
  "cssText" | "getPropertyValue" | "removeProperty" | "setProperty"
> {
  readonly #style: IDomStyle;

  constructor(style: IDomStyle) {
    this.#style = style;
  }

  get cssText(): string {
    return this.#style.cssText;
  }

  set cssText(text: string) {
    this.#style.cssText = text;
  }

  getPropertyValue(name: string): string {
    return this.#style.getPropertyValue(name);
  }

  setProperty(name: string, value: string | null, priority = ""): void {
    if (value === null || value === "") this.#style.removeProperty(name);
    else this.#style.setProperty(name, String(value), priority);
  }

  removeProperty(name: string): string {
    const value = this.getPropertyValue(name);
    this.#style.removeProperty(name);
    return value;
  }
}

/** The members of `style` that are not styles, and that tests don't have yet. */
const OTHER_MEMBERS: ReadonlySet<PropertyKey> = new Set([
  "getPropertyPriority",
  "item",
  "length",
  "parentRule",
]);

/** `style`, for the styles of an element itself. */
export function styleOf(style: IDomStyle): object {
  const methods = new StyleMethods(style);
  const assertIsStyle = (name: PropertyKey): void => {
    if (OTHER_MEMBERS.has(name)) throw missing(`"${String(name)}" of a style`);
  };
  return new Proxy(methods, {
    get(it, name) {
      assertIsStyle(name);
      if (typeof name === "symbol" || name in it) {
        const value: unknown = Reflect.get(it, name, it);
        return typeof value === "function" ? (value.bind(it) as unknown) : value;
      }
      return it.getPropertyValue(cssNameOf(name));
    },
    set(it, name, value: string | null) {
      assertIsStyle(name);
      if (name === "cssText") it.cssText = String(value);
      else it.setProperty(cssNameOf(String(name)), value);
      return true;
    },
  });
}

/** `dataset`: `dataset.taskId` is the attribute "data-task-id". */
export function datasetOf(dom: IDomElement): object {
  const attributeOf = (name: PropertyKey): string => `data-${toKebab(String(name))}`;
  const read = (name: PropertyKey): string | undefined =>
    typeof name === "symbol" ? undefined : (dom.getAttribute(attributeOf(name)) ?? undefined);
  return new Proxy(Object.create(null) as object, {
    get: (_, name) => read(name),
    set(_, name, value) {
      dom.setAttribute(attributeOf(name), String(value));
      return true;
    },
    has: (_, name) => read(name) !== undefined,
    deleteProperty(_, name) {
      dom.removeAttribute(attributeOf(name));
      return true;
    },
    ownKeys: () =>
      Array.from(dom.getAttributeNames())
        .filter((name) => name.startsWith("data-"))
        .map((name) => toCamel(name.slice("data-".length))),
    getOwnPropertyDescriptor(_, name) {
      const value = read(name);
      const isThere = value !== undefined;
      return isThere ? { value, writable: true, enumerable: true, configurable: true } : undefined;
    },
  });
}
