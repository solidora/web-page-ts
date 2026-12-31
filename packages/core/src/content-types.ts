import type { IAriaAttributes } from "./aria-types.ts";
import type {
  IElementEventReceiver,
  IKeyEvent,
  IOpenEvent,
  IOpenEventReceiver,
  IPageEvent,
  IPointerEvent,
  IValueEvent,
} from "./event-types.ts";
import type { Shortcut } from "./shortcut-types.ts";
import type {
  CreatableElementKind,
  ElementMap,
  IElement,
  SelectableElements,
  TypedInput,
} from "./types.ts";

/** Each kind of element that the code can create, and an input with its type. */
export type NewElementKind = CreatableElementKind | TypedInput;

/** Which element of a map a new one is: an input without a type is a field with a text. */
export type NewElementKey<K extends NewElementKind> = K extends "input" ? "textInput" : K;

type NewElement<K extends NewElementKind> = SelectableElements[NewElementKey<K>];

/** Kinds that contain nothing. */
export type VoidElementKind =
  | "area"
  | "br"
  | "checkbox"
  | "col"
  | "embed"
  | "hr"
  | "img"
  | "input"
  | "radio"
  | "source"
  | "track"
  | "wbr"
  | TypedInput;

// ------------------------------------------------------------------ attributes

type AttributeValue = string | number | boolean;

/** The name in HTML of the attribute behind a property. */
type AttributeNameOf<P extends string> = P extends "htmlFor"
  ? "for"
  : P extends "acceptCharset"
    ? "accept-charset"
    : P extends "trackKind"
      ? "kind"
      : Lowercase<P>;

type AttributesOfElement<TElement> = {
  readonly [
    P in Exclude<keyof TElement, "kind"> & string as TElement[P] extends AttributeValue | undefined
      ? AttributeNameOf<P>
      : never
  ]?: TElement[P] | undefined;
};

type AriaOfElement = {
  readonly [P in keyof IAriaAttributes as P extends "role" ? P : `aria-${Lowercase<P>}`]?:
    | IAriaAttributes[P]
    | undefined;
};

/** What an element only has at first, or changes in another way later. */
interface IFirstAttributes {
  /** Its classes, with a space between them. */
  readonly class?: string | undefined;
  /** Its styles, e.g. `"color: red; --size: 2px"`. */
  readonly style?: string | undefined;
}

interface IFirstOptionAttributes {
  /** Whether it is chosen at first. */
  readonly selected?: boolean | undefined;
}

interface IFirstCheckboxAttributes {
  /** What the form gets when it is checked: "on" when nothing says it. */
  readonly value?: string | undefined;
}

interface IFirstMediaAttributes {
  /** Whether it has no sound at first. */
  readonly muted?: boolean | undefined;
}

type FirstAttributesOf<K> = IFirstAttributes &
  (K extends "option"
    ? IFirstOptionAttributes
    : K extends "checkbox"
      ? IFirstCheckboxAttributes
      : K extends "audio" | "video"
        ? IFirstMediaAttributes
        : unknown);

type Letter =
  | ("a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m")
  | ("n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z");
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Not<L extends Letter> = Exclude<Letter, L> | Digit;

/**
 * The name of an attribute of yours: it has a dash, e.g. `"data-task"`. Those that start with "aria-"
 * are not yours: TypeScript knows them.
 */
export type CustomAttributeName =
  | `${Exclude<Letter, "a">}${string}-${string}`
  | `a-${string}`
  | `a${Not<"r">}${string}-${string}`
  | `ar-${string}`
  | `ar${Not<"i">}${string}-${string}`
  | `ari-${string}`
  | `ari${Not<"a">}${string}-${string}`
  | `aria${Letter | Digit}${string}-${string}`;

/** Attributes of yours. A number or a boolean is written as a text. */
export type CustomAttributes = {
  readonly [N in CustomAttributeName]?: AttributeValue | undefined;
};

/**
 * The attributes of a new element, by their name in HTML, with the types of its kind. Those that are
 * `undefined` are left out.
 */
export type ElementAttributes<K extends NewElementKind = NewElementKind> = {
  readonly [C in K]: AttributesOfElement<NewElement<C>> &
    AriaOfElement &
    FirstAttributesOf<C> &
    CustomAttributes;
}[K];

type KnownName<TAttributes> = keyof {
  [
    N in keyof TAttributes as string extends N
      ? never
      : N extends string
        ? {} extends Record<N, 1>
          ? never
          : N
        : never
  ]: 1;
};

/** The names of the attributes that need no value. */
type NameWithoutValue<TAttributes> =
  | {
      [N in KnownName<TAttributes> & keyof TAttributes]: true extends TAttributes[N] ? N : never;
    }[KnownName<TAttributes> & keyof TAttributes]
  | CustomAttributeName;

// ------------------------------------------------------------------ declarations

type Handler<TEvent> = ((event: TEvent) => void) | undefined;

/** What a new element listens to. Its listeners last as long as it does. */
interface IDeclaredHandlers<TElement> {
  readonly onClick?: Handler<IPointerEvent<TElement>>;
  readonly onPointerDown?: Handler<IPointerEvent<TElement>>;
  readonly onPointerMove?: Handler<IPointerEvent<TElement>>;
  readonly onPointerUp?: Handler<IPointerEvent<TElement>>;
  readonly onPointerEnter?: Handler<IPointerEvent<TElement>>;
  readonly onPointerLeave?: Handler<IPointerEvent<TElement>>;
  /** What to call for each key, or for each shortcut, e.g. `{ "ControlOrMeta+S": save }`. */
  readonly onKeyDown?:
    | Handler<IKeyEvent<TElement>>
    | { readonly [S in Shortcut]?: Handler<IKeyEvent<TElement>> };
  readonly onKeyUp?: Handler<IKeyEvent<TElement>>;
  readonly onValueChanging?: Handler<IValueEvent<TElement>>;
  readonly onValueChanged?: Handler<IValueEvent<TElement>>;
  readonly onFocused?: Handler<IPageEvent<TElement>>;
  readonly onUnfocused?: Handler<IPageEvent<TElement>>;
}

interface IDeclaredOpenHandler<TElement> {
  readonly onOpenChanged?: Handler<IOpenEvent<TElement>>;
}

interface IDeclaredElement<K extends NewElementKind> {
  readonly kind: K;
  readonly attributes?: ElementAttributes<K> | undefined;
}

interface IDeclaredContent {
  readonly content?: readonly ElementContent[] | undefined;
}

interface INoContent {
  readonly content?: undefined;
}

type DeclarationOf<K extends NewElementKind> = IDeclaredElement<K> &
  IDeclaredHandlers<NewElement<K>> &
  (K extends "details" ? IDeclaredOpenHandler<NewElement<K>> : unknown) &
  (K extends VoidElementKind ? INoContent : IDeclaredContent);

/**
 * A new element, as an object, e.g.
 * `{ kind: "li", attributes: { class: "task" }, content: ["Buy bread"], onClick: open }`.
 */
export type ElementDeclaration<K extends NewElementKind = NewElementKind> = {
  readonly [C in K]: DeclarationOf<C>;
}[K];

/**
 * An element of the page. It is only a part of `IElement`: with all of it, TypeScript would not find
 * the types of the handlers of a declaration.
 */
export type ExistingElement = Pick<IElement, "prepareSwap">;

/**
 * What an element can contain: a new element, one of this page, which moves, or a text. `undefined`
 * is left out, for what is only there sometimes.
 */
export type ElementContent = ElementDeclaration | ExistingElement | string | undefined;

/**
 * What the body contains at first: new elements and texts, as in `content.add()`. An element that
 * exists already can't be there, at any level: it belongs to a page.
 */
export type InitialContent = ElementDeclaration | string | undefined;

/** What the body contains at first, as a list or as a function that adds to it. */
export type InitialBody = readonly InitialContent[] | ((body: IContentBuilder) => void);

// ------------------------------------------------------------------ builders

interface IAttributesBuilder<TAttributes> {
  /**
   * Sets an attribute without a value, e.g. `withAttribute("hidden")`.
   * @throws {TypeError} If its kind has no such attribute.
   */
  withAttribute(name: NameWithoutValue<TAttributes>): this;
  /**
   * Sets an attribute, by its name in HTML. It wins over the same one of the object.
   * @throws {TypeError} If its kind has no such attribute, or this is a wrong value.
   */
  withAttribute<N extends keyof TAttributes>(name: N, value: TAttributes[N]): this;
}

/** What a new element is. The listeners last as long as it does. */
interface INewElementBuilder<K extends NewElementKind>
  extends
    IAttributesBuilder<ElementAttributes<K>>,
    IElementEventReceiver<NewElement<K>, SelectableElements, ElementBuilder<K>> {}

interface INewDetailsBuilder
  extends
    INewElementBuilder<"details">,
    IOpenEventReceiver<NewElement<"details">, SelectableElements, ElementBuilder<"details">> {
  onOpenChanged: IOpenEventReceiver<
    NewElement<"details">,
    SelectableElements,
    ElementBuilder<"details">
  >["onOpenChanged"];
}

/** Adds to a new element, or to the body at first, what it contains, in order. */
export interface IContentBuilder {
  /**
   * Adds an element, e.g. `with("button", { type: "button" }, (remove) => remove.withText("Remove"))`.
   * Both the attributes and the function are optional.
   * @throws {TypeError} If any of it is wrong.
   */
  with<K extends NewElementKind>(kind: K, configure?: (element: ElementBuilder<K>) => void): this;
  with<K extends NewElementKind>(
    kind: K,
    attributes: ElementAttributes<K> | undefined,
    configure?: (element: ElementBuilder<K>) => void,
  ): this;
  /** Adds a list of new elements, of elements of this page, which move, and of texts. */
  with(content: readonly ElementContent[]): this;
  /** Adds a text, after what is already there. */
  withText(text: string): this;
}

/** Makes a new element of this kind: its attributes, its content and its listeners. */
export type ElementBuilder<K extends NewElementKind = NewElementKind> = (K extends "details"
  ? INewDetailsBuilder
  : INewElementBuilder<K>) &
  (K extends VoidElementKind ? unknown : IContentBuilder);

// ------------------------------------------------------------------ the content of an element

/**
 * What an element contains. The index of an element counts the other elements, but not the texts.
 * The methods that add throw a `TypeError` for what can't be added: the body, an element of another
 * page, or one that contains this element. Nothing has then moved.
 */
export interface IContent<TElements extends ElementMap = SelectableElements> {
  /** All the text inside, that of the elements included. Setting it replaces everything. */
  text: string;
  /**
   * Adds a new element at the end, and gives it, e.g.
   * `add("li", { class: "task" }, (task) => task.withText("Buy bread"))`. Both the attributes and
   * the function are optional.
   */
  add<K extends NewElementKind>(
    kind: K,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  add<K extends NewElementKind>(
    kind: K,
    attributes: ElementAttributes<K> | undefined,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  /** Adds at the end a list of new elements, of elements of this page, which move, and of texts. */
  add(content: readonly ElementContent[]): void;
  /**
   * The same, at the start, at the end, or at an index: 0 is before the first element.
   * @throws {RangeError} If there are fewer elements than the index.
   */
  addAt<K extends NewElementKind>(
    place: ContentPlace,
    kind: K,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  addAt<K extends NewElementKind>(
    place: ContentPlace,
    kind: K,
    attributes: ElementAttributes<K> | undefined,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  addAt(place: ContentPlace, content: readonly ElementContent[]): void;
  /** Adds a text at the end. */
  addText(text: string): void;
  /** Replaces everything by a list, as `add` takes it. Elements that are in both stay the same. */
  replaceWith(content: readonly ElementContent[]): void;
  /** Removes everything. */
  clear(): void;
  /** The elements that are directly inside, in page order. */
  getAll(): readonly TElements["any"][];
}

/** Where to add in an element. */
export type ContentPlace = "start" | "end" | number;

/** Where to add beside an element: next to it, or in the content of its parent. */
export type SiblingPlace = "previous" | "next" | ContentPlace;
