import type { IDomCheckableElement, IDomElement } from "@solidora/web-page";
import { missing } from "./gap.ts";

// The properties that come from an attribute, and the ones of the fields.

interface IProperty {
  readonly get: (dom: IDomElement) => unknown;
  /** None: it can only be read. */
  readonly set?: (dom: IDomElement, value: unknown) => void;
}

/** The text of what the code gives, as the DOM reads it. */
const textOf = (value: unknown): string => String(value as string);

const setText =
  (attribute: string) =>
  (dom: IDomElement, value: unknown): void =>
    dom.setAttribute(attribute, textOf(value));

const text = (attribute: string): IProperty => ({
  get: (dom) => dom.getAttribute(attribute) ?? "",
  set: setText(attribute),
});

const flag = (attribute: string): IProperty => ({
  get: (dom) => dom.getAttribute(attribute) !== null,
  set(dom, value) {
    if (value) dom.setAttribute(attribute, "");
    else dom.removeAttribute(attribute);
  },
});

/** One of `values`, in lower case, or `other` when it is missing or wrong. */
const choice = (attribute: string, values: string, other: string): IProperty => ({
  get(dom) {
    const value = dom.getAttribute(attribute)?.toLowerCase() ?? "";
    return values.split(" ").includes(value) ? value : other;
  },
  set: setText(attribute),
});

/** An address: the DOM gives it in full, which depends on where the page is. */
const address = (attribute: string): IProperty => ({
  get(dom) {
    const value = dom.getAttribute(attribute) ?? "";
    if (value === "") return "";
    if (URL.canParse(value)) return new URL(value).href;
    throw missing(`"${attribute}" of a relative address, unlike getAttribute("${attribute}"),`);
  },
  set: setText(attribute),
});

/** What a field has now, which isn't what its attribute says. */
const state = (name: "checked" | "value"): IProperty => ({
  get: (dom) => (dom as IDomCheckableElement)[name],
  set(dom, value) {
    const field = dom as IDomCheckableElement;
    if (name === "checked") field.checked = Boolean(value);
    else field.value = value === null ? "" : textOf(value);
  },
});

const isMultiple = (dom: IDomElement): boolean => dom.getAttribute("multiple") !== null;

const INPUT_TYPES =
  "button checkbox color date datetime-local email file hidden image month number password radio range reset search submit tel text time url week";

/** The properties of every element, and the ones that only these elements have. */
const PROPERTIES: readonly (readonly [names: string, properties: Record<string, IProperty>])[] = [
  [
    "*",
    {
      id: text("id"),
      className: text("class"),
      title: text("title"),
      lang: text("lang"),
      dir: choice("dir", "ltr rtl auto", ""),
      hidden: flag("hidden"),
      inert: flag("inert"),
      autofocus: flag("autofocus"),
    },
  ],
  ["input button select textarea form fieldset iframe output", { name: text("name") }],
  ["input button select textarea fieldset optgroup option", { disabled: flag("disabled") }],
  ["input select textarea", { required: flag("required") }],
  ["input textarea", { readOnly: flag("readonly"), placeholder: text("placeholder") }],
  ["input select", { multiple: flag("multiple") }],
  ["input select textarea option", { value: state("value") }],
  [
    "input",
    {
      checked: state("checked"),
      defaultChecked: flag("checked"),
      defaultValue: text("value"),
      max: text("max"),
      min: text("min"),
      step: text("step"),
      type: choice("type", INPUT_TYPES, "text"),
    },
  ],
  ["button", { type: choice("type", "button reset submit", "submit"), value: text("value") }],
  ["textarea", { type: { get: () => "textarea" } }],
  ["select", { type: { get: (dom) => (isMultiple(dom) ? "select-multiple" : "select-one") } }],
  ["label output", { htmlFor: text("for") }],
  ["details dialog", { open: flag("open") }],
  ["img input area", { alt: text("alt") }],
  ["img input iframe audio video source script", { src: address("src") }],
  ["a area link", { href: address("href"), rel: text("rel"), target: text("target") }],
  ["a", { download: text("download") }],
];

/** Adds to `target` the properties that `dom` has. */
export function defineReflected(target: object, dom: IDomElement): void {
  for (const [names, properties] of PROPERTIES) {
    if (names !== "*" && !names.split(" ").includes(dom.localName)) continue;
    for (const [name, { get, set }] of Object.entries(properties)) {
      Object.defineProperty(target, name, {
        get: () => get(dom),
        set(value: unknown) {
          set?.(dom, value);
        },
      });
    }
  }
}
