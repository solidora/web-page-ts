import type { IDomElement } from "./dom.ts";
import type { ElementKind, IAriaAttributes, IElement, WebPageElements } from "./types.ts";
import { assertString } from "./validation.ts";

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

/**
 * When the element doesn't have the attribute, a "text" is empty, a "flag" is `false`, and an
 * "optional" is `undefined`.
 */
type AttributeType<T> = undefined extends T ? "optional" : T extends string ? "text" : "flag";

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

const ARIA_ATTRIBUTES: Readonly<Record<keyof IAriaAttributes, "optional">> = {
  role: "optional",
  ariaAtomic: "optional",
  ariaAutoComplete: "optional",
  ariaBrailleLabel: "optional",
  ariaBrailleRoleDescription: "optional",
  ariaBusy: "optional",
  ariaChecked: "optional",
  ariaColCount: "optional",
  ariaColIndex: "optional",
  ariaColIndexText: "optional",
  ariaColSpan: "optional",
  ariaCurrent: "optional",
  ariaDescription: "optional",
  ariaDisabled: "optional",
  ariaExpanded: "optional",
  ariaHasPopup: "optional",
  ariaHidden: "optional",
  ariaInvalid: "optional",
  ariaKeyShortcuts: "optional",
  ariaLabel: "optional",
  ariaLevel: "optional",
  ariaLive: "optional",
  ariaModal: "optional",
  ariaMultiLine: "optional",
  ariaMultiSelectable: "optional",
  ariaOrientation: "optional",
  ariaPlaceholder: "optional",
  ariaPosInSet: "optional",
  ariaPressed: "optional",
  ariaReadOnly: "optional",
  ariaRelevant: "optional",
  ariaRequired: "optional",
  ariaRoleDescription: "optional",
  ariaRowCount: "optional",
  ariaRowIndex: "optional",
  ariaRowIndexText: "optional",
  ariaRowSpan: "optional",
  ariaSelected: "optional",
  ariaSetSize: "optional",
  ariaSort: "optional",
  ariaValueMax: "optional",
  ariaValueMin: "optional",
  ariaValueNow: "optional",
  ariaValueText: "optional",
};

const COMMON_ATTRIBUTES = {
  ...ARIA_ATTRIBUTES,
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

const optionalProperty = (property: string, attribute: string): PropertyDescriptor => ({
  configurable: true,
  get(this: IAttributeOwner): string | undefined {
    return this.dom.getAttribute(attribute) ?? undefined;
  },
  set(this: IAttributeOwner, text: unknown) {
    if (text === undefined) return this.dom.removeAttribute(attribute);
    assertString(`The ${property}`, text);
    this.dom.setAttribute(attribute, text);
  },
});

const PROPERTIES = {
  flag: (_: string, attribute: string) => flagProperty(attribute),
  optional: optionalProperty,
  text: textProperty,
};

function attributeOf(property: string): string {
  if (property === "htmlFor") return "for";
  return property.toLowerCase().replace(/^aria/, "aria-");
}

/** Gives to `prototype` a property for each attribute of this kind. */
export function defineAttributes(prototype: IAttributeOwner, kind: ElementKind): void {
  const own = (OWN_ATTRIBUTES as Partial<Record<ElementKind, object>>)[kind];
  for (const [property, type] of Object.entries({ ...COMMON_ATTRIBUTES, ...own })) {
    const create = PROPERTIES[type as keyof typeof PROPERTIES];
    Object.defineProperty(prototype, property, create(property, attributeOf(property)));
  }
}
