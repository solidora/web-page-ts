import type { AriaRole } from "./aria-roles.ts";
import type { Autocomplete } from "./autocomplete.ts";
import type { InputLimit, InputType } from "./input-types.ts";
import type { PlainElementKind } from "./kinds.ts";
import type { ElementIdSelector, ElementSelector, SelectedKind } from "./selector-types.ts";
import type { Shortcut } from "./shortcut-types.ts";

// ------------------------------------------------------------------ events

/** What every event has. It goes from its element to the parents, then to the page. */
export interface IPageEvent {
  /**
   * The element it happened on. For what isn't one of our kinds, such as an SVG icon in a button,
   * the nearest parent that is.
   */
  readonly target: AnyElement;
  /** Stops what the browser does by itself, such as saving the page on Control+S. */
  readonly preventDefault: () => void;
  /** Stops the event from reaching the parents and the page. */
  readonly stopPropagation: () => void;
}

/** The keys that are held down during an event. */
export interface IModifierKeys {
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  /** Command on a Mac, or the Windows key. */
  readonly metaKey: boolean;
}

/** A key that goes down or up. */
export interface IKeyEvent extends IPageEvent, IModifierKeys {
  /** What the key gives, e.g. `"s"`, `"S"`, `"?"` or `"Enter"`. */
  readonly key: string;
  /** Whether the event comes from the key being held down. */
  readonly repeat: boolean;
}

/** Where the pointer is, in pixels, from the top left corner of what the browser shows. */
export interface IPointerPosition {
  readonly clientX: number;
  readonly clientY: number;
}

/** What the pointer does: a mouse, a finger or a pen. */
export interface IPagePointerEvent extends IPageEvent, IModifierKeys, IPointerPosition {
  /** 0 is the main button, 1 the middle one, 2 the secondary one, and -1 none, for a move. */
  readonly button: number;
}

/** What each `on...` method returns. */
export interface IEventListener {
  /** Stops listening. */
  readonly dispose: () => void;
  readonly [Symbol.dispose]: () => void;
}

/** Listens to the keyboard. */
export interface IKeyEventReceiver {
  /**
   * Calls `handler` when exactly the keys of `shortcut` are down, e.g. `"ControlOrMeta+S"`. While a
   * key is held down, it is called again. It isn't while an input method composes a character.
   * @throws {TypeError} If `shortcut` is not one, or `handler` is not a function.
   */
  onKeyDown(shortcut: Shortcut, handler: (event: IKeyEvent) => void): IEventListener;
  /**
   * Calls `handler` for each key that goes down.
   * @throws {TypeError} If `handler` is not a function.
   */
  onKeyDown(handler: (event: IKeyEvent) => void): IEventListener;
  /**
   * Calls `handler` for each key that goes up.
   * @throws {TypeError} If `handler` is not a function.
   */
  onKeyUp(handler: (event: IKeyEvent) => void): IEventListener;
}

/** Listens to the pointer. Each method throws a `TypeError` if `handler` is not a function. */
export interface IPointerEventReceiver {
  /** Calls `handler` for each click of the main button. Disabled controls have none. */
  onClick(handler: (event: IPagePointerEvent) => void): IEventListener;
  /** Calls `handler` for each button that goes down. */
  onPointerDown(handler: (event: IPagePointerEvent) => void): IEventListener;
  /** Calls `handler` for each move of the pointer. */
  onPointerMove(handler: (event: IPagePointerEvent) => void): IEventListener;
  /** Calls `handler` for each button that goes up. */
  onPointerUp(handler: (event: IPagePointerEvent) => void): IEventListener;
}

/**
 * Listens to what the user changes: what the code changes has no event. Each method throws a
 * `TypeError` if `handler` is not a function.
 */
export interface IValueEventReceiver {
  /** Calls `handler` for each change, e.g. each character. */
  onInput(handler: (event: IPageEvent) => void): IEventListener;
  /** Calls `handler` once a change is done: for a text field, on Enter or when it loses the focus. */
  onChange(handler: (event: IPageEvent) => void): IEventListener;
}

/**
 * Listens to the focus of one element: these events don't go to the parents. Each method throws a
 * `TypeError` if `handler` is not a function.
 */
export interface IFocusEventReceiver {
  /** Calls `handler` when the element gets the focus. */
  onFocus(handler: (event: IPageEvent) => void): IEventListener;
  /** Calls `handler` when the element loses the focus. */
  onBlur(handler: (event: IPageEvent) => void): IEventListener;
}

/** What the page and its elements can both listen to. */
export interface IPageEventReceiver
  extends IKeyEventReceiver, IPointerEventReceiver, IValueEventReceiver {}

// ------------------------------------------------------------------ elements

/** The classes of an element. Each method throws a `TypeError` for a class with a space. */
export interface IClassList {
  readonly add: (...names: readonly string[]) => void;
  readonly remove: (...names: readonly string[]) => void;
  /** Adds the class if it is missing, removes it otherwise. `force` says which one to do. */
  readonly toggle: (name: string, force?: boolean) => boolean;
  readonly contains: (name: string) => boolean;
}

/** What elements must have, all of it. */
export interface IElementFilter {
  /** Any class, even one that a selector can't have, e.g. `["done", "md:flex"]`. */
  readonly classNames?: readonly string[];
  /**
   * The value of each attribute, or `true` for any value, e.g. `{ title: "Help", required: true }`.
   */
  readonly attributes?: Readonly<Record<string, string | true>>;
}

/** Finds every element that is the same in some way. */
export interface IElementsGetter {
  /**
   * Every element of this kind inside, in page order, or an empty list. The list doesn't change
   * afterwards. `filter` keeps only those that have some classes and attributes.
   * @throws {TypeError} If `kind` is unknown, or `filter` has a wrong class or attribute.
   */
  getElements<K extends ElementKind>(
    kind: K,
    filter?: IElementFilter,
  ): readonly WebPageElements[K][];
  /**
   * Every element inside that a CSS selector finds, in page order, or an empty list, e.g.
   * `getElements("ul#tasks > li.done")` or `getElements("input[required], textarea")`. As in the
   * DOM, the first parts of the selector can be outside of this element.
   * @throws {TypeError} If `selector` is not one that `ElementSelector` accepts.
   */
  getElements<S extends string>(
    selector: ElementSelector<S>,
  ): readonly SelectableElements[SelectedKind<S>][];
}

/**
 * What an element says to assistive tools, such as screen readers. When the element doesn't have the
 * attribute, or has a wrong value, a boolean is `false`, a text is empty, and the rest is
 * `undefined`. Setting `undefined` removes it. A boolean that is set to `false` is written: for
 * `ariaExpanded`, "closed" isn't the same as "nothing to open", which `getAttribute` can tell.
 */
export interface IAriaAttributes {
  /**
   * What it is for assistive tools, e.g. `"menu"`, when its kind doesn't say it.
   * For several, use `setAttribute`.
   */
  role: AriaRole | undefined;
  /** Whether a change is read with all that is around it. */
  ariaAtomic: boolean;
  /** How a field suggests the end of what the user writes, e.g. `"list"`. */
  ariaAutoComplete: "inline" | "list" | "both" | "none" | undefined;
  /** Its name, in braille. */
  ariaBrailleLabel: string;
  /** What it is, in braille. */
  ariaBrailleRoleDescription: string;
  /** Whether it is still changing. */
  ariaBusy: boolean;
  /** Whether it is checked. `"mixed"` is for a part of what it stands for. */
  ariaChecked: boolean | "mixed";
  /** How many columns the whole table has. */
  ariaColCount: number | undefined;
  /** Its column in the whole table. */
  ariaColIndex: number | undefined;
  /** Its column, as a text. */
  ariaColIndexText: string;
  /** How many columns it takes. */
  ariaColSpan: number | undefined;
  /** Whether it is the current one, e.g. `"page"` for a link. */
  ariaCurrent: boolean | "page" | "step" | "location" | "date" | "time";
  /** What describes it. */
  ariaDescription: string;
  /** Whether the user can't use it. Unlike `disabled`, it doesn't prevent anything. */
  ariaDisabled: boolean;
  /** Whether what it opens is open. */
  ariaExpanded: boolean;
  /** What it opens, e.g. `"menu"`. `true` is a menu too. */
  ariaHasPopup: boolean | "menu" | "listbox" | "tree" | "grid" | "dialog";
  /** Whether assistive tools ignore it. */
  ariaHidden: boolean;
  /** Whether its value is wrong, or how, e.g. `"spelling"`. */
  ariaInvalid: boolean | "grammar" | "spelling";
  /** The shortcuts to it, e.g. `"Control+S"`. */
  ariaKeyShortcuts: string;
  /** Its name, when no text on the page gives it. */
  ariaLabel: string;
  /** Its level, e.g. of a title. */
  ariaLevel: number | undefined;
  /** How soon its changes are read, e.g. `"polite"`. */
  ariaLive: "assertive" | "polite" | "off" | undefined;
  /** Whether the user can only use it while it is open. */
  ariaModal: boolean;
  /** Whether it takes several lines. */
  ariaMultiLine: boolean;
  /** Whether several of its items can be selected. */
  ariaMultiSelectable: boolean;
  /** `"horizontal"` or `"vertical"`. */
  ariaOrientation: "horizontal" | "vertical" | undefined;
  /** An example of what to write in it. */
  ariaPlaceholder: string;
  /** Its place in the whole list. */
  ariaPosInSet: number | undefined;
  /** Whether it is pressed. `"mixed"` is for a part of what it stands for. */
  ariaPressed: boolean | "mixed";
  /** Whether the user can't change its value. */
  ariaReadOnly: boolean;
  /** Which of its changes are read, e.g. `"additions"`. For others together, use `setAttribute`. */
  ariaRelevant: "additions" | "removals" | "text" | "all" | "additions text" | undefined;
  /** Whether it needs a value. */
  ariaRequired: boolean;
  /** What it is, in words. */
  ariaRoleDescription: string;
  /** How many rows the whole table has. */
  ariaRowCount: number | undefined;
  /** Its row in the whole table. */
  ariaRowIndex: number | undefined;
  /** Its row, as a text. */
  ariaRowIndexText: string;
  /** How many rows it takes. */
  ariaRowSpan: number | undefined;
  /** Whether it is selected. */
  ariaSelected: boolean;
  /** How many items the whole list has. */
  ariaSetSize: number | undefined;
  /** How it is sorted, e.g. `"ascending"`. */
  ariaSort: "ascending" | "descending" | "none" | "other" | undefined;
  /** The highest value. */
  ariaValueMax: number | undefined;
  /** The lowest value. */
  ariaValueMin: number | undefined;
  /** Its value. */
  ariaValueNow: number | undefined;
  /** Its value, as a text. */
  ariaValueText: string;
}

/** Where a link or a form opens: in one of these, or in a window with this name. */
export type OpeningTarget = "_blank" | "_self" | "_parent" | "_top" | (string & {});

/** What another site gets of the user's identity. */
export type CrossOrigin = "anonymous" | "use-credentials";

/** How much of the page's address another one gets. */
export type ReferrerPolicy =
  | "no-referrer"
  | "no-referrer-when-downgrade"
  | "origin"
  | "origin-when-cross-origin"
  | "same-origin"
  | "strict-origin"
  | "strict-origin-when-cross-origin"
  | "unsafe-url";

/** A new version of an element, ready to be shown. */
export interface IPreparedSwap<TElement> {
  /**
   * Replaces the old version by the new one, which this gives.
   * @throws {Error} If this was already done or disposed of, or the old one isn't on the page.
   */
  swap(): TElement;
  /** Forgets the new version. After `swap()`, this does nothing. */
  dispose(): void;
  [Symbol.dispose](): void;
}

/** An element of the page: the same object each time, so `===` compares two elements. */
export interface IElement<TKind extends ElementKind = ElementKind>
  extends IElementsGetter, IPageEventReceiver, IFocusEventReceiver, IAriaAttributes {
  /** What it is, which TypeScript can use: `if (element.kind === "checkbox") element.checked`. */
  readonly kind: TKind;
  /** Empty when the element has none. */
  id: string;
  /** The text of the element and of what it contains. Setting it replaces everything inside. */
  textContent: string;
  readonly classList: IClassList;
  /** The text that a browser shows next to the pointer. Empty when the element has none. */
  title: string;
  /** Whether it has the "hidden" attribute. Styles can hide it too, which this doesn't say. */
  hidden: boolean;
  /** Whether the user can't use it, nor anything inside. */
  inert: boolean;
  /** The language of its text, e.g. `"fr"`. Empty when the element has none of its own. */
  lang: string;
  /** The key that goes to it, with others that depend on the browser. */
  accessKey: string;
  /** The direction of its text. */
  dir: "ltr" | "rtl" | "auto" | undefined;
  /** The keyboard that a phone shows. */
  inputMode:
    | "none"
    | "text"
    | "tel"
    | "url"
    | "email"
    | "numeric"
    | "decimal"
    | "search"
    | undefined;
  /** What the Enter key of a phone says. */
  enterKeyHint: "enter" | "done" | "go" | "next" | "previous" | "search" | "send" | undefined;
  /** Whether the user can write in it. `undefined` when only its parents say it. */
  contentEditable: boolean | "plaintext-only" | undefined;
  /** Whether the user can drag it. `undefined` when it depends on its kind. */
  draggable: boolean | undefined;
  /** Whether the browser checks the spelling. `undefined` when it chooses. */
  spellcheck: boolean | undefined;
  /** Whether a tool can translate it. `undefined` when only its parents say it. */
  translate: boolean | undefined;
  /** `undefined` when the element doesn't have it. */
  getAttribute(name: string): string | undefined;
  /** @throws {TypeError} If this would change the kind, e.g. the "type" of a checkbox. */
  setAttribute(name: string, value: string): void;
  /** @throws {TypeError} If this would change the kind, e.g. the "type" of a checkbox. */
  removeAttribute(name: string): void;
  /** Gives it the focus, if it can have it. */
  focus(): void;
  /** Takes the focus away from it. */
  blur(): void;
  /**
   * Adds `children` at the end. One that is already on the page moves.
   * @throws {TypeError} If one is the body, contains this element, or comes from another page.
   */
  append(...children: readonly IElement[]): void;
  /**
   * Takes the element off the page. It can be appended again.
   * @throws {TypeError} If it is the body.
   */
  remove(): void;
  /**
   * Prepares a new version of this element, to show it later in one go with `swap()`. `prepare` gets
   * a copy of this element with nothing inside, which isn't on the page: it fills it, and can be
   * async. The browser then draws it without showing it, so that `swap()` is fast.
   *
   * What has the same id and kind in both versions keeps its focus, its scroll position and what
   * the user typed, checked or chose. Listeners stay on the old elements.
   * @throws {Error} If this element isn't on the page. As for any other error, the promise rejects.
   * @throws {TypeError} If it is the body.
   */
  prepareSwap(
    prepare: (next: WebPageElements[TKind]) => void | Promise<void>,
  ): Promise<IPreparedSwap<WebPageElements[TKind]>>;
  /**
   * The element itself, or its nearest parent, of this kind.
   * @throws {TypeError} If `kind` is unknown.
   */
  closest<K extends ElementKind>(kind: K): WebPageElements[K] | undefined;
}

/** A link. Each property is empty when the link doesn't have it. */
export interface ILinkElement extends IElement<"a"> {
  /** As it is written, e.g. `"/help"`: the DOM gives the whole address instead. */
  href: string;
  /** Where it opens, e.g. `"_blank"`. */
  target: OpeningTarget;
  /** What the other page is to this one, e.g. `"noopener"`. */
  rel: string;
  /** The name of the file that it saves. */
  download: string;
  /** The language of the other page, e.g. `"fr"`. */
  hreflang: string;
  /** What the other page is made of, e.g. `"application/pdf"`. */
  type: string;
  /** The addresses to tell when the user follows it, with a space between them. */
  ping: string;
  referrerPolicy: ReferrerPolicy | undefined;
}

/** An image. Each property is empty when the image doesn't have it. */
export interface IImageElement extends IElement<"img"> {
  /** As it is written, e.g. `"/logo.svg"`: the DOM gives the whole address instead. */
  src: string;
  /** The text to use instead of the image. */
  alt: string;
  /** Other sizes of the image, e.g. `"/logo.png 1x, /logo-big.png 2x"`. */
  srcset: string;
  /** How wide it is on the page, to choose one of `srcset`. */
  sizes: string;
  /** The "map" with its links, e.g. `"#places"`. */
  useMap: string;
  /** Whether its link says where the user clicked. */
  isMap: boolean;
  /** Whether the browser waits until the user is near it. */
  loading: "eager" | "lazy";
  decoding: "sync" | "async" | "auto";
  fetchPriority: "high" | "low" | "auto";
  crossOrigin: CrossOrigin | undefined;
  referrerPolicy: ReferrerPolicy | undefined;
}

/** The label of a field. */
export interface ILabelElement extends IElement<"label"> {
  /** The id of its field, or an empty string: the field can be inside of the label instead. */
  htmlFor: string;
}

/** A form. Each text is empty when the form doesn't have it. */
export interface IFormElement extends IElement<"form"> {
  name: string;
  /** Where it goes, as it is written: the DOM gives the whole address instead. */
  action: string;
  /** Where the answer opens, e.g. `"_blank"`. */
  target: OpeningTarget;
  method: "get" | "post" | "dialog";
  /** How the fields are sent. */
  enctype: "application/x-www-form-urlencoded" | "multipart/form-data" | "text/plain";
  /** Whether the browser can fill the fields. */
  autocomplete: "on" | "off";
  rel: string;
  /** Whether the browser doesn't check the fields first. */
  noValidate: boolean;
}

/** A group of fields. */
export interface IFieldsetElement extends IElement<"fieldset"> {
  name: string;
  /** Whether all the fields inside are disabled, but for those in its "legend". */
  disabled: boolean;
}

/** What opens and closes. */
export interface IOpenableElement<
  TKind extends "details" | "dialog" = "details" | "dialog",
> extends IElement<TKind> {
  open: boolean;
}

/** A sound or a video. */
export interface IMediaElement<
  TKind extends "audio" | "video" = "audio" | "video",
> extends IElement<TKind> {
  /** As it is written: the DOM gives the whole address instead. */
  src: string;
  /** Whether the browser shows its buttons. */
  controls: boolean;
  autoplay: boolean;
  /** Whether it starts again at its end. */
  loop: boolean;
  /** What to load before it plays. `undefined` when the browser chooses. */
  preload: "none" | "metadata" | "auto" | undefined;
  crossOrigin: CrossOrigin | undefined;
}

/** A video. */
export interface IVideoElement extends IMediaElement<"video"> {
  /** The image to show first, as it is written. */
  poster: string;
}

/** Another page inside of this one. */
export interface IFrameElement extends IElement<"iframe"> {
  /** As it is written: the DOM gives the whole address instead. */
  src: string;
  name: string;
  /** What the other page may use, e.g. `"fullscreen"`. */
  allow: string;
  /** Whether the browser waits until the user is near it. */
  loading: "eager" | "lazy";
  referrerPolicy: ReferrerPolicy | undefined;
}

/** The title of a row or of a column. */
export interface ITableHeaderElement extends IElement<"th"> {
  /** What it is the title of. */
  scope: "row" | "col" | "rowgroup" | "colgroup" | undefined;
}

/** What every field of a form has. */
export interface IFieldProperties {
  /** What the form calls it, or an empty string. */
  name: string;
  /** Whether the form needs it. */
  required: boolean;
  disabled: boolean;
}

/** What a field to type in has. */
export interface ITextFieldProperties extends IFieldProperties {
  value: string;
  /** The text to show while the field is empty, or an empty string. */
  placeholder: string;
  /** What the browser can fill it with, e.g. `"email"`. */
  autocomplete: Autocomplete | undefined;
  /** Whether the user can't change the value. */
  readOnly: boolean;
}

/** A button. */
export interface IButtonElement extends IElement<"button"> {
  /** What it does to its form: "submit" when nothing says it. */
  type: "submit" | "button" | "reset";
  name: string;
  /** What the form gets when this button sends it. */
  value: string;
  disabled: boolean;
}

/**
 * A field with a text value: any HTML input but a checkbox or a radio button. When a selector says
 * its type, as `"input#age[type='number']"` does, its properties are more exact.
 */
export interface IInputElement<TType extends InputType = InputType>
  extends IElement<"input">, ITextFieldProperties {
  /** What it is: "text" when nothing says it. */
  type: TType;
  /** The files that it takes, e.g. `"image/*"`. */
  accept: string;
  /** The regular expression that the whole value must match. */
  pattern: string;
  /** The lowest value: a number, or a text such as `"2030-01-31"` when it is a date or a time. */
  min: InputLimit<TType> | undefined;
  /** The highest value. */
  max: InputLimit<TType> | undefined;
  /** What the values are multiples of. */
  step: number | "any" | undefined;
  /** Whether it takes several files, or several e-mail addresses. */
  multiple: boolean;
}

/** A field with several lines. */
export interface ITextareaElement extends IElement<"textarea">, ITextFieldProperties {}

/** A list to choose from. */
export interface ISelectElement extends IElement<"select">, IFieldProperties {
  /** The value of the chosen option, or an empty string. With `multiple`, of the first one. */
  value: string;
  /** What the browser can fill it with, e.g. `"country"`. */
  autocomplete: Autocomplete | undefined;
  /** Whether several options can be chosen. */
  multiple: boolean;
}

/** One choice of a "select". */
export interface IOptionElement extends IElement<"option"> {
  /** Its text, when it has no value of its own. */
  value: string;
  /** What the list shows: its text, when it has no label of its own. */
  label: string;
  disabled: boolean;
}

/** A group of options. */
export interface IOptgroupElement extends IElement<"optgroup"> {
  /** What the list shows above the group. */
  label: string;
  /** Whether all its options are disabled. */
  disabled: boolean;
}

/** A checkbox. */
export interface ICheckboxElement extends IElement<"checkbox">, IFieldProperties {
  checked: boolean;
}

/** A radio button. */
export interface IRadioElement extends IElement<"radio">, IFieldProperties {
  /** Checking one unchecks the others with the same `name` in the same form. */
  checked: boolean;
  value: string;
}

type PlainElements = { readonly [K in PlainElementKind]: IElement<K> };

/**
 * The element of each kind. Kinds are the HTML tag names, but for "checkbox" and "radio", which are
 * inputs in HTML.
 */
export interface WebPageElements extends PlainElements {
  readonly a: ILinkElement;
  readonly audio: IMediaElement<"audio">;
  readonly button: IButtonElement;
  readonly checkbox: ICheckboxElement;
  readonly details: IOpenableElement<"details">;
  readonly dialog: IOpenableElement<"dialog">;
  readonly fieldset: IFieldsetElement;
  readonly form: IFormElement;
  readonly iframe: IFrameElement;
  readonly img: IImageElement;
  readonly input: IInputElement;
  readonly label: ILabelElement;
  readonly optgroup: IOptgroupElement;
  readonly option: IOptionElement;
  readonly radio: IRadioElement;
  readonly select: ISelectElement;
  readonly textarea: ITextareaElement;
  readonly th: ITableHeaderElement;
  readonly video: IVideoElement;
}

/** Each kind of element. */
export type ElementKind = keyof WebPageElements;

/** Each kind of element that the code can create: every one but the body. */
export type CreatableElementKind = Exclude<ElementKind, "body">;

/** An input with its type, as `createElement()` takes it and as a selector finds it. */
export type TypedInput<TType extends InputType = InputType> =
  | `input[type='${TType}']`
  | `input[type="${TType}"]`;

type TypedInputs = {
  readonly [T in InputType as TypedInput<T>]: IInputElement<T>;
};

/** The element of each kind, and of each type of input. */
export interface SelectableElements extends WebPageElements, TypedInputs {}

/** An element of any kind: testing its `kind` tells which one. */
export type AnyElement = WebPageElements[ElementKind];

// ------------------------------------------------------------------ the page

/** Says which element to find. */
export interface IElementId {
  readonly id: string;
}

/** Finds one element. */
export interface IElementGetter {
  readonly getElement: {
    /**
     * The element with this id, e.g. `getElement("button", { id: "save" })`.
     * @throws {Error} If it is missing, or of another kind.
     * @throws {TypeError} If `kind` is unknown, or the id is not a string or is empty.
     */
    <K extends ElementKind>(kind: K, by: IElementId): WebPageElements[K];
    /**
     * The element with this kind and id, e.g. `getElement("button#save")`, or
     * `getElement("input#age[type='number']")` for an input. An id that CSS can't have as is, such
     * as "a.b" or "1", needs `{ id: "a.b" }`.
     * @throws {Error} If it is missing, or of another kind or type.
     * @throws {TypeError} If `selector` is not one that `ElementIdSelector` accepts.
     */
    <S extends string>(selector: ElementIdSelector<S>): SelectableElements[SelectedKind<S>];
  };
}

/** Creates elements. */
export interface IElementCreator {
  /**
   * A new element, which is not on the page until it is appended, e.g. `createElement("li")` or
   * `createElement("input[type='number']")`.
   * @throws {TypeError} If `kind` is unknown, or is "body".
   */
  readonly createElement: <K extends CreatableElementKind | TypedInput>(
    kind: K,
  ) => SelectableElements[K];
}

/** A web page: what to inject in the code that uses one. */
export interface IWebPageProvider
  extends IElementGetter, IElementsGetter, IElementCreator, IPageEventReceiver {
  /**
   * Where to append what has no other parent.
   * @throws {Error} If the browser hasn't read the body yet: load the code as a module.
   */
  readonly body: IElement<"body">;
}
