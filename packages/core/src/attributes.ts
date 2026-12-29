import { ARIA_ATTRIBUTES } from "./aria.ts";
import type { IAttributeType } from "./attribute-type.ts";
import { AUTOCOMPLETE_TYPE } from "./autocomplete.ts";
import type { IDomElement } from "./dom.ts";
import { readAttribute, writeAttribute } from "./held-attributes.ts";
import { limitOf, STEP } from "./input-limits.ts";
import { INPUT_TYPES } from "./input-types.ts";
import { choice, choiceOr, FLAG, optionalFlag, TEXT } from "./text-types.ts";
import type { CrossOrigin, ElementKind, IElement, WebPageElements } from "./types.ts";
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

/** What reads and writes an attribute. For some, it depends on the element. */
type AttributeType<T> = IAttributeType<T> | ((dom: IDomElement) => IAttributeType<T>);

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

const COMMON_ATTRIBUTES = {
  accessKey: TEXT,
  hidden: FLAG,
  id: TEXT,
  inert: FLAG,
  lang: TEXT,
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

const FIELD_ATTRIBUTES = { disabled: FLAG, name: TEXT, required: FLAG } as const;

const TEXT_FIELD_ATTRIBUTES = {
  ...FIELD_ATTRIBUTES,
  autocomplete: AUTOCOMPLETE_TYPE,
  placeholder: TEXT,
  readOnly: FLAG,
} as const;

const MEDIA_ATTRIBUTES = {
  autoplay: FLAG,
  controls: FLAG,
  crossOrigin: CROSS_ORIGIN,
  loop: FLAG,
  preload: choice("none", "metadata", "auto"),
  src: TEXT,
} as const;

const OWN_ATTRIBUTES: OwnAttributes = {
  a: {
    download: TEXT,
    href: TEXT,
    hreflang: TEXT,
    ping: TEXT,
    referrerPolicy: REFERRER_POLICY,
    rel: TEXT,
    target: TEXT,
    type: TEXT,
  },
  audio: MEDIA_ATTRIBUTES,
  button: {
    disabled: FLAG,
    name: TEXT,
    type: choiceOr("submit", "submit", "button", "reset"),
    value: TEXT,
  },
  checkbox: FIELD_ATTRIBUTES,
  details: { open: FLAG },
  dialog: { open: FLAG },
  fieldset: { disabled: FLAG, name: TEXT },
  form: {
    action: TEXT,
    autocomplete: choiceOr("on", "on", "off"),
    enctype: choiceOr(
      "application/x-www-form-urlencoded",
      "application/x-www-form-urlencoded",
      "multipart/form-data",
      "text/plain",
    ),
    method: choiceOr("get", "get", "post", "dialog"),
    name: TEXT,
    noValidate: FLAG,
    rel: TEXT,
    target: TEXT,
  },
  iframe: { allow: TEXT, loading: LOADING, referrerPolicy: REFERRER_POLICY, name: TEXT, src: TEXT },
  img: {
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
    accept: TEXT,
    max: limitOf,
    min: limitOf,
    multiple: FLAG,
    pattern: TEXT,
    step: STEP,
    type: choiceOr("text", ...INPUT_TYPES),
  },
  label: { htmlFor: TEXT },
  optgroup: { disabled: FLAG, label: TEXT },
  option: { disabled: FLAG },
  radio: FIELD_ATTRIBUTES,
  select: { ...FIELD_ATTRIBUTES, autocomplete: AUTOCOMPLETE_TYPE, multiple: FLAG },
  textarea: TEXT_FIELD_ATTRIBUTES,
  th: { scope: choice("row", "col", "rowgroup", "colgroup") },
  video: { ...MEDIA_ATTRIBUTES, poster: TEXT },
};

/** What has a property for each of its attributes. */
interface IAttributeOwner {
  readonly dom: IDomElement;
}

const textOf = (value: unknown): string | undefined =>
  value === undefined ? undefined : String(value as string | number | boolean);

const propertyFor = (
  property: string,
  attribute: string,
  type: AttributeType<unknown>,
): PropertyDescriptor => {
  const typeFor = typeof type === "function" ? type : () => type;
  return {
    configurable: true,
    get(this: IAttributeOwner): unknown {
      return typeFor(this.dom).read(readAttribute(this.dom, attribute));
    },
    set(this: IAttributeOwner, value: unknown) {
      const { expected, accepts, write = textOf } = typeFor(this.dom);
      if (!accepts(value)) {
        throw new TypeError(`The ${property} must be ${expected}, not ${describe(value)}`);
      }
      writeAttribute(this.dom, attribute, write(value) ?? null);
    },
  };
};

function attributeOf(property: string): string {
  if (property === "htmlFor") return "for";
  return property.toLowerCase().replace(/^aria/, "aria-");
}

/** Gives to `prototype` a property for each attribute of this kind. */
export function defineAttributes(prototype: IAttributeOwner, kind: ElementKind): void {
  const own = (OWN_ATTRIBUTES as Partial<Record<ElementKind, object>>)[kind];
  const all: Readonly<Record<string, AttributeType<unknown>>> = {
    ...COMMON_ATTRIBUTES,
    ...ARIA_ATTRIBUTES,
    ...own,
  };
  for (const [property, type] of Object.entries(all)) {
    Object.defineProperty(prototype, property, propertyFor(property, attributeOf(property), type));
  }
}
