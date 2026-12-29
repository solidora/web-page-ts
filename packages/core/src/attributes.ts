import { ARIA_ATTRIBUTES, type IAttributeType } from "./aria.ts";
import type { IDomElement } from "./dom.ts";
import type { ElementKind, IElement, WebPageElements } from "./types.ts";
import { assertString, describe } from "./validation.ts";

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

/** A "text" is empty when the element doesn't have the attribute, and a "flag" is `false`. */
type AttributeType<T> = T extends string ? "text" : "flag";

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
  accessKey: "text",
  hidden: "flag",
  id: "text",
  inert: "flag",
  lang: "text",
  title: "text",
} as const satisfies { readonly [P in keyof IElement]?: AttributeType<IElement[P]> };

const FIELD_ATTRIBUTES = { disabled: "flag", name: "text", required: "flag" } as const;

const TEXT_FIELD_ATTRIBUTES = {
  ...FIELD_ATTRIBUTES,
  autocomplete: "text",
  placeholder: "text",
  readOnly: "flag",
} as const;

const MEDIA_ATTRIBUTES = { autoplay: "flag", controls: "flag", loop: "flag", src: "text" } as const;

const OWN_ATTRIBUTES: OwnAttributes = {
  a: {
    download: "text",
    href: "text",
    hreflang: "text",
    ping: "text",
    rel: "text",
    target: "text",
    type: "text",
  },
  audio: MEDIA_ATTRIBUTES,
  button: { disabled: "flag", name: "text", value: "text" },
  checkbox: FIELD_ATTRIBUTES,
  details: { open: "flag" },
  dialog: { open: "flag" },
  fieldset: { disabled: "flag", name: "text" },
  form: { action: "text", name: "text", noValidate: "flag", rel: "text", target: "text" },
  iframe: { allow: "text", name: "text", src: "text" },
  img: { alt: "text", isMap: "flag", sizes: "text", src: "text", srcset: "text", useMap: "text" },
  input: {
    ...TEXT_FIELD_ATTRIBUTES,
    accept: "text",
    max: "text",
    min: "text",
    multiple: "flag",
    pattern: "text",
    step: "text",
  },
  label: { htmlFor: "text" },
  optgroup: { disabled: "flag", label: "text" },
  option: { disabled: "flag" },
  radio: FIELD_ATTRIBUTES,
  select: { ...FIELD_ATTRIBUTES, autocomplete: "text", multiple: "flag" },
  textarea: TEXT_FIELD_ATTRIBUTES,
  video: { ...MEDIA_ATTRIBUTES, poster: "text" },
};

/** What has a property for each of its attributes. */
interface IAttributeOwner {
  readonly dom: IDomElement;
}

const textProperty = (property: string, attribute: string): PropertyDescriptor => ({
  configurable: true,
  get(this: IAttributeOwner): string {
    return this.dom.getAttribute(attribute) ?? "";
  },
  set(this: IAttributeOwner, text: unknown) {
    assertString(`The ${property}`, text);
    this.dom.setAttribute(attribute, text);
  },
});

const flagProperty = (attribute: string): PropertyDescriptor => ({
  configurable: true,
  get(this: IAttributeOwner): boolean {
    return this.dom.getAttribute(attribute) !== null;
  },
  set(this: IAttributeOwner, isSet: unknown) {
    if (isSet) this.dom.setAttribute(attribute, "");
    else this.dom.removeAttribute(attribute);
  },
});

const ariaProperty = (
  property: string,
  attribute: string,
  { expected, accepts, read }: IAttributeType<unknown>,
): PropertyDescriptor => ({
  configurable: true,
  get(this: IAttributeOwner): unknown {
    return read(this.dom.getAttribute(attribute));
  },
  set(this: IAttributeOwner, value: unknown) {
    if (!accepts(value)) {
      throw new TypeError(`The ${property} must be ${expected}, not ${describe(value)}`);
    }
    if (value === undefined) this.dom.removeAttribute(attribute);
    else this.dom.setAttribute(attribute, String(value as string | number | boolean));
  },
});

/** Gives to `prototype` a property for each attribute of this kind. */
export function defineAttributes(prototype: IAttributeOwner, kind: ElementKind): void {
  const own = (OWN_ATTRIBUTES as Partial<Record<ElementKind, object>>)[kind];
  for (const [property, type] of Object.entries({ ...COMMON_ATTRIBUTES, ...own })) {
    const attribute = property === "htmlFor" ? "for" : property.toLowerCase();
    Object.defineProperty(
      prototype,
      property,
      type === "text" ? textProperty(property, attribute) : flagProperty(attribute),
    );
  }
  for (const [property, type] of Object.entries(ARIA_ATTRIBUTES)) {
    const attribute = property.toLowerCase().replace(/^aria/, "aria-");
    Object.defineProperty(prototype, property, ariaProperty(property, attribute, type));
  }
}
