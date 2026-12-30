import { ARIA_ATTRIBUTES } from "./aria.ts";
import type { IAriaAttributes } from "./aria-types.ts";
import type { IAttributeType } from "./attribute-type.ts";
import { AUTOCOMPLETE_TYPE } from "./autocomplete.ts";
import type { IDomElement } from "./dom.ts";
import { readAttribute, writeAttribute } from "./held-attributes.ts";
import { limitOf, STEP } from "./input-limits.ts";
import { INPUT_TYPES } from "./input-types.ts";
import { ANY_NUMBER, WHOLE_NUMBER } from "./number-types.ts";
import { choice, choiceOr, exactChoice, FLAG, optionalFlag, TEXT } from "./text-types.ts";
import { customTextOf, isCustomName } from "./named-values.ts";
import type { CrossOrigin, ElementKind, FormEncoding, IElement, WebPageElements } from "./types.ts";
import { describe } from "./validation.ts";

/** What isn't only an attribute, and has code of its own in element.ts. */
interface IComputedProperties {
  readonly checkbox: "checked";
  readonly input: "value";
  readonly option: "label" | "value";
  readonly radio: "checked" | "value";
  readonly select: "value";
  readonly textarea: "value";
}

type ComputedPropertyOf<K extends ElementKind> = K extends keyof IComputedProperties
  ? IComputedProperties[K]
  : never;

/** What reads and writes an attribute. For some, it depends on the "type" of the element. */
type AttributeType<T> = IAttributeType<T> | ((type: string | null) => IAttributeType<T>);

type AttributeTypes = Readonly<Record<string, AttributeType<unknown>>>;

/** The properties that only some kinds have. */
type OwnPropertyOf<K extends ElementKind> = Exclude<
  keyof WebPageElements[K],
  keyof IElement | ComputedPropertyOf<K>
>;

/** Every kind that has some: the compiler notices what is missing here, or in types.ts. */
type OwnAttributes = {
  readonly [K in ElementKind as [OwnPropertyOf<K>] extends [never] ? never : K]: {
    readonly [P in OwnPropertyOf<K>]: AttributeType<WebPageElements[K][P]>;
  };
};

const POPOVER: IAttributeType<"auto" | "manual" | undefined> = {
  ...choice("auto", "manual"),
  // As in the DOM, no text is "auto", and any other one is "manual".
  read: (text) => {
    if (text === null) return undefined;
    return text === "" ? "auto" : choiceOr("manual", "auto", "manual").read(text);
  },
};

const COMMON_ATTRIBUTES = {
  accessKey: TEXT,
  autocapitalize: choice("off", "none", "on", "sentences", "words", "characters"),
  autofocus: FLAG,
  hidden: FLAG,
  id: TEXT,
  inert: FLAG,
  lang: TEXT,
  popover: POPOVER,
  tabIndex: WHOLE_NUMBER,
  title: TEXT,
  dir: choice("ltr", "rtl", "auto"),
  inputMode: choice("none", "text", "tel", "url", "email", "numeric", "decimal", "search"),
  enterKeyHint: choice("enter", "done", "go", "next", "previous", "search", "send"),
  contentEditable: optionalFlag({
    "": true,
    true: true,
    false: false,
    "plaintext-only": "plaintext-only",
  }),
  draggable: optionalFlag<never>({ true: true, false: false }),
  spellcheck: optionalFlag<never>({ "": true, true: true, false: false }),
  translate: optionalFlag<never>({ "": true, yes: true, no: false }),
} as const satisfies { readonly [P in keyof IElement]?: AttributeType<IElement[P]> };

const CROSS_ORIGIN: IAttributeType<CrossOrigin | undefined> = {
  ...choice("anonymous", "use-credentials"),
  // As in the DOM, any other text is "anonymous".
  read: (text) =>
    text === null ? undefined : choiceOr("anonymous", "anonymous", "use-credentials").read(text),
};

const REFERRER_POLICY = choice(
  "no-referrer",
  "no-referrer-when-downgrade",
  "origin",
  "origin-when-cross-origin",
  "same-origin",
  "strict-origin",
  "strict-origin-when-cross-origin",
  "unsafe-url",
);

const LOADING = choiceOr("eager", "eager", "lazy");

const FORM_ENCODING = [
  "application/x-www-form-urlencoded",
  "multipart/form-data",
  "text/plain",
] as const satisfies readonly FormEncoding[];

const SIZE_ATTRIBUTES = { height: WHOLE_NUMBER, width: WHOLE_NUMBER } as const;

const FIELD_ATTRIBUTES = { disabled: FLAG, form: TEXT, name: TEXT, required: FLAG } as const;

const TEXT_FIELD_ATTRIBUTES = {
  ...FIELD_ATTRIBUTES,
  autocomplete: AUTOCOMPLETE_TYPE,
  dirName: TEXT,
  maxLength: WHOLE_NUMBER,
  minLength: WHOLE_NUMBER,
  placeholder: TEXT,
  readOnly: FLAG,
} as const;

/** What a button that sends a form says instead of the form. */
const SENDING_ATTRIBUTES = {
  formAction: TEXT,
  formEnctype: choice(...FORM_ENCODING),
  formMethod: choice("get", "post", "dialog"),
  formNoValidate: FLAG,
  formTarget: TEXT,
} as const;

const MEDIA_ATTRIBUTES = {
  autoplay: FLAG,
  controls: FLAG,
  crossOrigin: CROSS_ORIGIN,
  loop: FLAG,
  preload: choice("none", "metadata", "auto"),
  src: TEXT,
} as const;

const LINK_ATTRIBUTES = {
  download: TEXT,
  href: TEXT,
  ping: TEXT,
  referrerPolicy: REFERRER_POLICY,
  rel: TEXT,
  target: TEXT,
} as const;

const CELL_ATTRIBUTES = { colSpan: WHOLE_NUMBER, headers: TEXT, rowSpan: WHOLE_NUMBER } as const;

const OWN_ATTRIBUTES: OwnAttributes = {
  a: { ...LINK_ATTRIBUTES, hreflang: TEXT, type: TEXT },
  area: {
    ...LINK_ATTRIBUTES,
    alt: TEXT,
    coords: TEXT,
    shape: choice("rect", "circle", "poly", "default"),
  },
  audio: MEDIA_ATTRIBUTES,
  blockquote: { cite: TEXT },
  button: {
    ...SENDING_ATTRIBUTES,
    disabled: FLAG,
    form: TEXT,
    name: TEXT,
    popoverTarget: TEXT,
    popoverTargetAction: choiceOr("toggle", "toggle", "show", "hide"),
    type: choiceOr("submit", "submit", "button", "reset"),
    value: TEXT,
  },
  canvas: SIZE_ATTRIBUTES,
  checkbox: FIELD_ATTRIBUTES,
  col: { span: WHOLE_NUMBER },
  colgroup: { span: WHOLE_NUMBER },
  data: { value: TEXT },
  del: { cite: TEXT, dateTime: TEXT },
  details: { open: FLAG },
  dialog: { open: FLAG },
  embed: { ...SIZE_ATTRIBUTES, src: TEXT, type: TEXT },
  fieldset: { disabled: FLAG, form: TEXT, name: TEXT },
  form: {
    acceptCharset: TEXT,
    action: TEXT,
    autocomplete: choiceOr("on", "on", "off"),
    enctype: choiceOr(FORM_ENCODING[0], ...FORM_ENCODING),
    method: choiceOr("get", "get", "post", "dialog"),
    name: TEXT,
    noValidate: FLAG,
    rel: TEXT,
    target: TEXT,
  },
  iframe: {
    ...SIZE_ATTRIBUTES,
    allow: TEXT,
    allowFullscreen: FLAG,
    loading: LOADING,
    name: TEXT,
    referrerPolicy: REFERRER_POLICY,
    sandbox: TEXT,
    src: TEXT,
    srcdoc: TEXT,
  },
  img: {
    ...SIZE_ATTRIBUTES,
    alt: TEXT,
    crossOrigin: CROSS_ORIGIN,
    decoding: choiceOr("auto", "sync", "async", "auto"),
    fetchPriority: choiceOr("auto", "high", "low", "auto"),
    loading: LOADING,
    referrerPolicy: REFERRER_POLICY,
    isMap: FLAG,
    sizes: TEXT,
    src: TEXT,
    srcset: TEXT,
    useMap: TEXT,
  },
  input: {
    ...TEXT_FIELD_ATTRIBUTES,
    ...SENDING_ATTRIBUTES,
    ...SIZE_ATTRIBUTES,
    accept: TEXT,
    alt: TEXT,
    capture: choice("user", "environment"),
    list: TEXT,
    max: limitOf,
    min: limitOf,
    multiple: FLAG,
    pattern: TEXT,
    size: WHOLE_NUMBER,
    src: TEXT,
    step: STEP,
    type: choiceOr("text", ...INPUT_TYPES),
  },
  ins: { cite: TEXT, dateTime: TEXT },
  label: { htmlFor: TEXT },
  li: { value: WHOLE_NUMBER },
  map: { name: TEXT },
  meter: {
    high: ANY_NUMBER,
    low: ANY_NUMBER,
    max: ANY_NUMBER,
    min: ANY_NUMBER,
    optimum: ANY_NUMBER,
    value: ANY_NUMBER,
  },
  object: { ...SIZE_ATTRIBUTES, data: TEXT, form: TEXT, name: TEXT, type: TEXT },
  ol: { reversed: FLAG, start: WHOLE_NUMBER, type: exactChoice("1", "a", "A", "i", "I") },
  optgroup: { disabled: FLAG, label: TEXT },
  option: { disabled: FLAG },
  output: { form: TEXT, htmlFor: TEXT, name: TEXT },
  progress: { max: ANY_NUMBER, value: ANY_NUMBER },
  q: { cite: TEXT },
  radio: FIELD_ATTRIBUTES,
  select: {
    ...FIELD_ATTRIBUTES,
    autocomplete: AUTOCOMPLETE_TYPE,
    multiple: FLAG,
    size: WHOLE_NUMBER,
  },
  source: { ...SIZE_ATTRIBUTES, media: TEXT, sizes: TEXT, src: TEXT, srcset: TEXT, type: TEXT },
  td: CELL_ATTRIBUTES,
  textarea: {
    ...TEXT_FIELD_ATTRIBUTES,
    cols: WHOLE_NUMBER,
    rows: WHOLE_NUMBER,
    wrap: choiceOr("soft", "soft", "hard"),
  },
  th: { ...CELL_ATTRIBUTES, abbr: TEXT, scope: choice("row", "col", "rowgroup", "colgroup") },
  time: { dateTime: TEXT },
  track: {
    default: FLAG,
    label: TEXT,
    src: TEXT,
    srclang: TEXT,
    trackKind: choiceOr(
      "subtitles",
      "subtitles",
      "captions",
      "descriptions",
      "chapters",
      "metadata",
    ),
  },
  video: { ...MEDIA_ATTRIBUTES, ...SIZE_ATTRIBUTES, playsInline: FLAG, poster: TEXT },
};

/** What a new element has besides its properties, by its name in HTML. */
const FIRST_ATTRIBUTES: { readonly [K in ElementKind]?: AttributeTypes } = {
  audio: { muted: FLAG },
  checkbox: { checked: FLAG, value: TEXT },
  input: { value: (type) => (type === "number" ? ANY_NUMBER : TEXT) },
  option: { label: TEXT, selected: FLAG, value: TEXT },
  radio: { checked: FLAG, value: TEXT },
  select: { value: TEXT },
  textarea: { value: TEXT },
  video: { muted: FLAG },
};

/** The names in HTML that are not those of the properties in lower case. */
const HTML_NAMES: Readonly<Partial<Record<string, string>>> = {
  acceptCharset: "accept-charset",
  htmlFor: "for",
  trackKind: "kind",
};

const htmlNameOf = (property: string): string => HTML_NAMES[property] ?? property.toLowerCase();

const ariaNameOf = (property: string): string =>
  property === "role" ? property : `aria-${property.toLowerCase()}`;

const propertiesOf = (kind: ElementKind): AttributeTypes => ({
  ...COMMON_ATTRIBUTES,
  ...(OWN_ATTRIBUTES as Partial<Record<ElementKind, AttributeTypes>>)[kind],
});

/** What has a property for each of its attributes. */
interface IAttributeOwner {
  readonly dom: IDomElement;
}

const textOf = (value: unknown): string | undefined =>
  value === undefined ? undefined : String(value as string | number | boolean);

/**
 * What to write in an attribute for `value`, or `undefined` to remove it.
 * @throws {TypeError} If the attribute can't have this value.
 */
function write(
  what: string,
  type: AttributeType<unknown>,
  inputType: string | null,
  value: unknown,
): string | undefined {
  const { expected, accepts, write: toText = textOf } = readType(type, inputType);
  if (!accepts(value)) throw new TypeError(`${what} must be ${expected}, not ${describe(value)}`);
  return toText(value);
}

const readType = (
  type: AttributeType<unknown>,
  inputType: string | null,
): IAttributeType<unknown> => (typeof type === "function" ? type(inputType) : type);

const propertyFor = (
  what: string,
  attribute: string,
  type: AttributeType<unknown>,
): PropertyDescriptor => ({
  configurable: true,
  get(this: IAttributeOwner): unknown {
    const { dom } = this;
    return readType(type, dom.getAttribute("type")).read(readAttribute(dom, attribute));
  },
  set(this: IAttributeOwner, value: unknown) {
    const { dom } = this;
    const text = write(what, type, dom.getAttribute("type"), value);
    writeAttribute(dom, attribute, text ?? null);
  },
});

/** Gives to `prototype` a property for each attribute of this kind. */
export function defineAttributes(prototype: IAttributeOwner, kind: ElementKind): void {
  for (const [property, type] of Object.entries(propertiesOf(kind))) {
    const descriptor = propertyFor(`The ${property}`, htmlNameOf(property), type);
    Object.defineProperty(prototype, property, descriptor);
  }
}

/** What `element.aria` is. */
class Aria implements IAttributeOwner {
  declare readonly dom: IDomElement;

  constructor(dom: IDomElement) {
    // Test runners print it: this would show the whole page.
    Object.defineProperty(this, "dom", { value: dom });
  }
}

for (const [property, type] of Object.entries(ARIA_ATTRIBUTES)) {
  const descriptor = propertyFor(`The aria.${property}`, ariaNameOf(property), type);
  Object.defineProperty(Aria.prototype, property, descriptor);
}

export const createAria = (dom: IDomElement): IAriaAttributes =>
  new Aria(dom) as unknown as IAriaAttributes;

const newAttributes = new Map<ElementKind, AttributeTypes>();

/** The type of each attribute that a new element of this kind can have, by its name in HTML. */
function newAttributesOf(kind: ElementKind): AttributeTypes {
  let known = newAttributes.get(kind);
  if (known === undefined) {
    known = {
      class: TEXT,
      style: TEXT,
      ...rename(propertiesOf(kind), htmlNameOf),
      ...rename(ARIA_ATTRIBUTES, ariaNameOf),
      ...FIRST_ATTRIBUTES[kind],
    };
    newAttributes.set(kind, known);
  }
  return known;
}

const rename = (types: AttributeTypes, nameOf: (property: string) => string): AttributeTypes =>
  Object.fromEntries(Object.entries(types).map(([property, type]) => [nameOf(property), type]));

/**
 * What to write in the attribute `name` of a new element, or `undefined` for nothing. `type` is that
 * of an input.
 * @throws {TypeError} If this kind has no such attribute, or it can't have this value.
 */
export function readNewAttribute(
  kind: ElementKind,
  type: string | undefined,
  name: string,
  value: unknown,
): string | undefined {
  if (value === undefined) return undefined;
  const types = newAttributesOf(kind);
  if (Object.hasOwn(types, name)) {
    return write(`The attribute ${name}`, types[name], type ?? null, value);
  }
  if (isCustomName(name)) return customTextOf(name, value);
  throw new TypeError(`The kind ${describe(kind)} has no attribute ${describe(name)}`);
}
