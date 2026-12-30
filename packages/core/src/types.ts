import type { IAriaAttributes } from "./aria-types.ts";
import type { Autocomplete } from "./autocomplete.ts";
import type {
  ElementAttributes,
  ElementBuilder,
  ElementContent,
  ElementDeclaration,
  IContent,
  NewElementKey,
  NewElementKind,
  SiblingPlace,
} from "./content-types.ts";
import type {
  IElementEventReceiver,
  IOpenEventReceiver,
  IPageEventReceiver,
} from "./event-types.ts";
import type { IClasses, ICustomAttributes, IStyle } from "./facet-types.ts";
import type { InputLimit, InputType, InputValue } from "./input-types.ts";
import type { PlainElementKind } from "./kinds.ts";
import type { ElementIdSelector, ElementSelector, SelectedKind } from "./selector-types.ts";

/** Where `getAll()` looks. */
export interface IInsideOptions {
  /** `"children"` is for what is directly inside only. Default: `"descendants"`. */
  readonly level?: InsideLevel;
}

/** What elements must have, all of it. */
export interface IElementFilter {
  /** Any class, even one that a selector can't have, e.g. `["done", "md:flex"]`. */
  readonly classes?: readonly string[];
  /**
   * The value of each attribute, or `true` for any value, e.g. `{ title: "Help", required: true }`.
   */
  readonly attributes?: Readonly<Record<string, string | true>>;
}

/** What the elements inside must have, and where to look. */
export interface IInsideFilter extends IElementFilter, IInsideOptions {}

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

/** Which elements inside: the ones directly inside only, or all of them. */
export type InsideLevel = "children" | "descendants";

/** What an element has inside and around, and what it listens to. */
export interface IElementOnPage<
  TSelf,
  TElements extends ElementMap = SelectableElements,
> extends IElementEventReceiver<TSelf, TElements> {
  /** What it contains: to add, replace or remove. */
  readonly content: IContent<TElements>;
  /**
   * Every element of this kind inside, in page order, or an empty list. The list doesn't change
   * afterwards. `filter` keeps only those that have some classes and attributes.
   * @throws {TypeError} If `kind` is unknown, or `filter` has a wrong class or attribute.
   */
  getAll<K extends ElementKind>(kind: K, filter?: IInsideFilter): readonly TElements[K][];
  /**
   * Every element inside that a CSS selector finds, in page order, or an empty list, e.g.
   * `getAll("li.done")` or `getAll("input[required], textarea")`. As in the DOM, the first parts of
   * the selector can be outside of this element.
   * @throws {TypeError} If `selector` is not one that `ElementSelector` accepts.
   */
  getAll<S extends string>(
    selector: ElementSelector<S>,
    options?: IInsideOptions,
  ): readonly TElements[SelectedKind<S>][];
  /**
   * The element itself, or its nearest parent, of this kind.
   * @throws {TypeError} If `kind` is unknown.
   */
  closest<K extends ElementKind>(kind: K): TElements[K] | undefined;
  /**
   * Adds a new element beside this one, and gives it: next to it (`"previous"` or `"next"`), or in
   * the content of its parent (`"start"`, `"end"` or an index, as `content.addAt()`).
   * @throws {Error} If this element has no parent.
   * @throws {RangeError} If the parent contains fewer elements than the index.
   * @throws {TypeError} If it is the body, or what to add can't be added.
   */
  addSiblingAt<K extends NewElementKind>(
    place: SiblingPlace,
    kind: K,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  addSiblingAt<K extends NewElementKind>(
    place: SiblingPlace,
    kind: K,
    attributes: ElementAttributes<K> | undefined,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  /** Adds beside this one a list of new elements, of elements of this page, and of texts. */
  addSiblingAt(place: SiblingPlace, content: readonly ElementContent[]): void;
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
  prepareSwap(prepare: (next: TSelf) => void | Promise<void>): Promise<IPreparedSwap<TSelf>>;
}

/**
 * An element of the page: the same object each time, so `===` compares two elements. Its attributes
 * are properties: when it doesn't have one, a text is empty and a boolean is `false`. Setting a text
 * to `undefined` removes it.
 */
export interface IElement<
  TKind extends ElementKind = ElementKind,
  TSelf = WebPageElements[TKind],
> extends IElementOnPage<TSelf> {
  /** What it is, which TypeScript can use: `if (element.kind === "checkbox") element.checked`. */
  readonly kind: TKind;
  readonly classes: IClasses;
  /** Its own styles, by their name in CSS. */
  readonly style: IStyle;
  /** The attributes of yours, such as `"data-task"`. Those of HTML are properties. */
  readonly attributes: ICustomAttributes;
  /** What it says to assistive tools, e.g. `aria.expanded = true`. */
  readonly aria: IAriaAttributes;
  get id(): string;
  set id(value: string | undefined);
  /** The text that a browser shows next to the pointer. */
  get title(): string;
  set title(value: string | undefined);
  /** Whether it has the "hidden" attribute. Styles can hide it too, which this doesn't say. */
  hidden: boolean;
  /** Whether the user can't use it, nor anything inside. */
  inert: boolean;
  /** Whether the browser gives it the focus when the page opens. */
  autofocus: boolean;
  /**
   * Its place among what the Tab key goes to: 0 is that of the page, and -1 only lets the code give
   * it the focus. `undefined` when it depends on its kind.
   */
  tabIndex: number | undefined;
  /** The language of its text, e.g. `"fr"`. */
  get lang(): string;
  set lang(value: string | undefined);
  /** The key that goes to it, with others that depend on the browser. */
  get accessKey(): string;
  set accessKey(value: string | undefined);
  /** The direction of its text. */
  dir: "ltr" | "rtl" | "auto" | undefined;
  /** Which letters the keyboard of a phone writes as capitals. */
  autocapitalize: "off" | "none" | "on" | "sentences" | "words" | "characters" | undefined;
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
  /** Whether it shows above the page once a button opens it, and how the user closes it. */
  popover: "auto" | "manual" | undefined;
  /** Whether the browser checks the spelling. `undefined` when it chooses. */
  spellcheck: boolean | undefined;
  /** Whether a tool can translate it. `undefined` when only its parents say it. */
  translate: boolean | undefined;
  /**
   * Whether a selector finds it, e.g. `matches("li.done")`.
   * @throws {TypeError} If `selector` is not one that `ElementSelector` accepts.
   */
  matches<S extends string>(selector: ElementSelector<S>): boolean;
  /** Gives it the focus, if it can have it. */
  focus(): void;
  /** Takes the focus away from it. */
  unfocus(): void;
  /**
   * Takes the element off the page. It can be added again.
   * @throws {TypeError} If it is the body.
   */
  remove(): void;
}

/** A link. Each property is empty when the link doesn't have it. */
export interface ILinkElement extends IElement<"a"> {
  /** As it is written, e.g. `"/help"`: the DOM gives the whole address instead. */
  get href(): string;
  set href(value: string | undefined);
  /** Where it opens, e.g. `"_blank"`. */
  get target(): OpeningTarget;
  set target(value: OpeningTarget | undefined);
  /** What the other page is to this one, e.g. `"noopener"`. */
  get rel(): string;
  set rel(value: string | undefined);
  /** The name of the file that it saves. */
  get download(): string;
  set download(value: string | undefined);
  /** The language of the other page, e.g. `"fr"`. */
  get hreflang(): string;
  set hreflang(value: string | undefined);
  /** What the other page is made of, e.g. `"application/pdf"`. */
  get type(): string;
  set type(value: string | undefined);
  /** The addresses to tell when the user follows it, with a space between them. */
  get ping(): string;
  set ping(value: string | undefined);
  referrerPolicy: ReferrerPolicy | undefined;
}

/** An image. Each property is empty when the image doesn't have it. */
export interface IImageElement extends IElement<"img"> {
  /** As it is written, e.g. `"/logo.svg"`: the DOM gives the whole address instead. */
  get src(): string;
  set src(value: string | undefined);
  /** The text to use instead of the image. */
  get alt(): string;
  set alt(value: string | undefined);
  /** Other sizes of the image, e.g. `"/logo.png 1x, /logo-big.png 2x"`. */
  get srcset(): string;
  set srcset(value: string | undefined);
  /** How wide it is on the page, to choose one of `srcset`. */
  get sizes(): string;
  set sizes(value: string | undefined);
  /** The "map" with its links, e.g. `"#places"`. */
  get useMap(): string;
  set useMap(value: string | undefined);
  /** Whether its link says where the user clicked. */
  isMap: boolean;
  /** Whether the browser waits until the user is near it. */
  loading: "eager" | "lazy";
  decoding: "sync" | "async" | "auto";
  fetchPriority: "high" | "low" | "auto";
  crossOrigin: CrossOrigin | undefined;
  referrerPolicy: ReferrerPolicy | undefined;
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
}

/** The label of a field. */
export interface ILabelElement extends IElement<"label"> {
  /** The id of its field, or an empty string: the field can be inside of the label instead. */
  get htmlFor(): string;
  set htmlFor(value: string | undefined);
}

/** How a form sends its fields. */
export type FormEncoding =
  | "application/x-www-form-urlencoded"
  | "multipart/form-data"
  | "text/plain";

/** A form. Each text is empty when the form doesn't have it. */
export interface IFormElement extends IElement<"form"> {
  get name(): string;
  set name(value: string | undefined);
  /** Where it goes, as it is written: the DOM gives the whole address instead. */
  get action(): string;
  set action(value: string | undefined);
  /** Where the answer opens, e.g. `"_blank"`. */
  get target(): OpeningTarget;
  set target(value: OpeningTarget | undefined);
  method: "get" | "post" | "dialog";
  /** How the fields are sent. */
  enctype: FormEncoding;
  /** The encoding of the text, e.g. `"utf-8"`. */
  get acceptCharset(): string;
  set acceptCharset(value: string | undefined);
  /** Whether the browser can fill the fields. */
  autocomplete: "on" | "off";
  get rel(): string;
  set rel(value: string | undefined);
  /** Whether the browser doesn't check the fields first. */
  noValidate: boolean;
}

/** A group of fields. */
export interface IFieldsetElement extends IElement<"fieldset"> {
  get name(): string;
  set name(value: string | undefined);
  /** Whether all the fields inside are disabled, but for those in its "legend". */
  disabled: boolean;
  /** The id of its form, when it isn't inside of it. */
  get form(): string;
  set form(value: string | undefined);
}

/** What opens and closes. */
export interface IOpenableElement<
  TKind extends "details" | "dialog" = "details" | "dialog",
> extends IElement<TKind> {
  open: boolean;
}

/** What opens and closes when the user clicks on its "summary". */
export interface IDetailsElement
  extends IOpenableElement<"details">, IOpenEventReceiver<IDetailsElement> {
  onOpenChanged: IOpenEventReceiver<IDetailsElement>["onOpenChanged"];
}

/** A sound or a video. */
export interface IMediaElement<
  TKind extends "audio" | "video" = "audio" | "video",
> extends IElement<TKind> {
  /** As it is written: the DOM gives the whole address instead. */
  get src(): string;
  set src(value: string | undefined);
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
  get poster(): string;
  set poster(value: string | undefined);
  /** Whether a phone plays it in the page, and not over it. */
  playsInline: boolean;
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
}

/** Another page inside of this one. */
export interface IFrameElement extends IElement<"iframe"> {
  /** As it is written: the DOM gives the whole address instead. */
  get src(): string;
  set src(value: string | undefined);
  get name(): string;
  set name(value: string | undefined);
  /** What the other page may use, e.g. `"fullscreen"`. */
  get allow(): string;
  set allow(value: string | undefined);
  allowFullscreen: boolean;
  /** What the other page may do, e.g. `"allow-scripts"`. Without it, everything. */
  get sandbox(): string;
  set sandbox(value: string | undefined);
  /** The HTML of the other page, instead of its address. */
  get srcdoc(): string;
  set srcdoc(value: string | undefined);
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
  /** Whether the browser waits until the user is near it. */
  loading: "eager" | "lazy";
  referrerPolicy: ReferrerPolicy | undefined;
}

/** A cell of a table, or the title of a row or of a column. */
export interface ITableCellElement<
  TKind extends "td" | "th" = "td" | "th",
> extends IElement<TKind> {
  /** How many columns it takes: 1 when it doesn't say it. */
  colSpan: number | undefined;
  /** How many rows it takes: 1 when it doesn't say it. */
  rowSpan: number | undefined;
  /** The ids of its titles, with a space between them. */
  get headers(): string;
  set headers(value: string | undefined);
}

/** The title of a row or of a column. */
export interface ITableHeaderElement extends ITableCellElement<"th"> {
  /** What it is the title of. */
  scope: "row" | "col" | "rowgroup" | "colgroup" | undefined;
  /** A shorter title. */
  get abbr(): string;
  set abbr(value: string | undefined);
}

/** One or several columns. */
export interface ITableColumnElement<
  TKind extends "col" | "colgroup" = "col" | "colgroup",
> extends IElement<TKind> {
  /** How many columns it is for: 1 when it doesn't say it. */
  span: number | undefined;
}

/** A link on a part of an image. */
export interface IAreaElement extends IElement<"area"> {
  /** The text to use instead of the image. */
  get alt(): string;
  set alt(value: string | undefined);
  /** Where the part is, in pixels, e.g. `"0,0,50,50"`. */
  get coords(): string;
  set coords(value: string | undefined);
  shape: "rect" | "circle" | "poly" | "default" | undefined;
  /** As it is written: the DOM gives the whole address instead. */
  get href(): string;
  set href(value: string | undefined);
  get target(): OpeningTarget;
  set target(value: OpeningTarget | undefined);
  get rel(): string;
  set rel(value: string | undefined);
  get download(): string;
  set download(value: string | undefined);
  get ping(): string;
  set ping(value: string | undefined);
  referrerPolicy: ReferrerPolicy | undefined;
}

/** The parts of an image that are links. */
export interface IMapElement extends IElement<"map"> {
  /** What the `useMap` of the image has after "#". */
  get name(): string;
  set name(value: string | undefined);
}

/** Where the code draws. */
export interface ICanvasElement extends IElement<"canvas"> {
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
}

/** A text of another author, or of another page. */
export interface IQuoteElement<
  TKind extends "blockquote" | "q" = "blockquote" | "q",
> extends IElement<TKind> {
  /** The address it comes from, as it is written. */
  get cite(): string;
  set cite(value: string | undefined);
}

/** What was added or removed. */
export interface IEditElement<TKind extends "del" | "ins" = "del" | "ins"> extends IElement<TKind> {
  /** The address that says why, as it is written. */
  get cite(): string;
  set cite(value: string | undefined);
  /** When, e.g. `"2030-01-31"`. */
  get dateTime(): string;
  set dateTime(value: string | undefined);
}

/** A date, a time or a duration. */
export interface ITimeElement extends IElement<"time"> {
  /** As a program reads it, e.g. `"2030-01-31"`. */
  get dateTime(): string;
  set dateTime(value: string | undefined);
}

/** A text, and its value for a program. */
export interface IDataElement extends IElement<"data"> {
  value: string;
}

/** A list with numbers. */
export interface IOrderedListElement extends IElement<"ol"> {
  /** The number of the first item: 1 when it doesn't say it. */
  start: number | undefined;
  /** Whether the numbers go down. */
  reversed: boolean;
  /** How it writes the numbers. */
  type: "1" | "a" | "A" | "i" | "I" | undefined;
}

/** An item of a list. */
export interface IListItemElement extends IElement<"li"> {
  /** Its number, in a list that has some, when it doesn't follow the one before. */
  value: number | undefined;
}

/** How much there is of something. */
export interface IMeterElement extends IElement<"meter"> {
  value: number | undefined;
  /** 0 when it doesn't say it. */
  min: number | undefined;
  /** 1 when it doesn't say it. */
  max: number | undefined;
  /** What is under it is low. */
  low: number | undefined;
  /** What is over it is high. */
  high: number | undefined;
  /** The best value. */
  optimum: number | undefined;
}

/** How much of something is done. */
export interface IProgressElement extends IElement<"progress"> {
  /** `undefined` when nobody knows. */
  value: number | undefined;
  /** 1 when it doesn't say it. */
  max: number | undefined;
}

/** What something gives, such as a sum. */
export interface IOutputElement extends IElement<"output"> {
  /** The ids of what it comes from, with a space between them. */
  get htmlFor(): string;
  set htmlFor(value: string | undefined);
  get name(): string;
  set name(value: string | undefined);
  /** The id of its form, when it isn't inside of it. */
  get form(): string;
  set form(value: string | undefined);
}

/** Something that another program shows. */
export interface IEmbedElement extends IElement<"embed"> {
  /** As it is written: the DOM gives the whole address instead. */
  get src(): string;
  set src(value: string | undefined);
  /** What it is made of, e.g. `"application/pdf"`. */
  get type(): string;
  set type(value: string | undefined);
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
}

/** Something that the browser or another program shows. */
export interface IObjectElement extends IElement<"object"> {
  /** Its address, as it is written. */
  get data(): string;
  set data(value: string | undefined);
  /** What it is made of, e.g. `"application/pdf"`. */
  get type(): string;
  set type(value: string | undefined);
  get name(): string;
  set name(value: string | undefined);
  /** The id of its form, when it isn't inside of it. */
  get form(): string;
  set form(value: string | undefined);
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
}

/** One file of a "picture", of a sound or of a video. */
export interface ISourceElement extends IElement<"source"> {
  /** As it is written: the DOM gives the whole address instead. */
  get src(): string;
  set src(value: string | undefined);
  /** For a "picture", the image in several sizes. */
  get srcset(): string;
  set srcset(value: string | undefined);
  /** How wide the image is on the page, to choose one of `srcset`. */
  get sizes(): string;
  set sizes(value: string | undefined);
  /** When to use it, e.g. `"(min-width: 800px)"`. */
  get media(): string;
  set media(value: string | undefined);
  /** What it is made of, e.g. `"image/webp"`. */
  get type(): string;
  set type(value: string | undefined);
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
}

/** The texts of a sound or of a video. */
export interface ITrackElement extends IElement<"track"> {
  /** As it is written: the DOM gives the whole address instead. */
  get src(): string;
  set src(value: string | undefined);
  /** What HTML calls its "kind". */
  trackKind: "subtitles" | "captions" | "descriptions" | "chapters" | "metadata";
  /** Its language, e.g. `"fr"`. */
  get srclang(): string;
  set srclang(value: string | undefined);
  /** What the user chooses it by. */
  get label(): string;
  set label(value: string | undefined);
  /** Whether it is the one to use, unless the user chooses another one. */
  default: boolean;
}

/** What every field of a form has. */
export interface IFieldProperties {
  /** What the form calls it, or an empty string. */
  get name(): string;
  set name(value: string | undefined);
  /** Whether the form needs it. */
  required: boolean;
  disabled: boolean;
  /** The id of its form, when it isn't inside of it. */
  get form(): string;
  set form(value: string | undefined);
}

/** What a field to type in has. */
export interface ITextFieldProperties extends IFieldProperties {
  /** The text to show while the field is empty, or an empty string. */
  get placeholder(): string;
  set placeholder(value: string | undefined);
  /** What the browser can fill it with, e.g. `"email"`. */
  autocomplete: Autocomplete | undefined;
  /** Whether the user can't change the value. */
  readOnly: boolean;
  /** How many characters it takes at least. */
  minLength: number | undefined;
  /** How many characters it takes at most. */
  maxLength: number | undefined;
  /** What the form calls the direction of the text, to send it too. */
  get dirName(): string;
  set dirName(value: string | undefined);
}

/** A button. */
export interface IButtonElement extends IElement<"button"> {
  /** What it does to its form: "submit" when nothing says it. */
  type: "submit" | "button" | "reset";
  get name(): string;
  set name(value: string | undefined);
  /** What the form gets when this button sends it. */
  value: string;
  disabled: boolean;
  /** The id of its form, when it isn't inside of it. */
  get form(): string;
  set form(value: string | undefined);
  /** Where the form goes with it, instead of its own `action`. */
  get formAction(): string;
  set formAction(value: string | undefined);
  /** How the fields are sent with it, instead of the `enctype` of the form. */
  formEnctype: FormEncoding | undefined;
  /** Instead of the `method` of the form. */
  formMethod: "get" | "post" | "dialog" | undefined;
  /** Whether the browser doesn't check the fields first. */
  formNoValidate: boolean;
  /** Where the answer opens, instead of the `target` of the form. */
  get formTarget(): OpeningTarget;
  set formTarget(value: OpeningTarget | undefined);
  /** The id of the "popover" that it opens or closes. */
  get popoverTarget(): string;
  set popoverTarget(value: string | undefined);
  popoverTargetAction: "toggle" | "show" | "hide";
}

/**
 * A field with a text value: any HTML input but a checkbox or a radio button. When a selector says
 * its type, as `"input#age[type='number']"` does, its properties are more exact.
 */
export interface IInputElement<TType extends InputType = InputType>
  extends IElement<"input", IInputElement<TType>>, ITextFieldProperties {
  /** A number, or nothing, for the type "number", and a text for the others. */
  value: InputValue<TType>;
  /** What it is: "text" when nothing says it. */
  type: TType;
  /** The files that it takes, e.g. `"image/*"`. */
  get accept(): string;
  set accept(value: string | undefined);
  /** The regular expression that the whole value must match. */
  get pattern(): string;
  set pattern(value: string | undefined);
  /** The lowest value: a number, or a text such as `"2030-01-31"` when it is a date or a time. */
  min: InputLimit<TType> | undefined;
  /** The highest value. */
  max: InputLimit<TType> | undefined;
  /** What the values are multiples of. */
  step: number | "any" | undefined;
  /** Whether it takes several files, or several e-mail addresses. */
  multiple: boolean;
  /** The id of a "datalist", with values to suggest. */
  get list(): string;
  set list(value: string | undefined);
  /** How many characters it shows. */
  size: number | undefined;
  /** Which camera of a phone takes the file. */
  capture: "user" | "environment" | undefined;
  /** For the type "image", as it is written. */
  get src(): string;
  set src(value: string | undefined);
  /** For the type "image", the text to use instead. */
  get alt(): string;
  set alt(value: string | undefined);
  /** In pixels, before the styles. */
  width: number | undefined;
  /** In pixels, before the styles. */
  height: number | undefined;
  /** Where the form goes with it, instead of its own `action`. */
  get formAction(): string;
  set formAction(value: string | undefined);
  /** How the fields are sent with it, instead of the `enctype` of the form. */
  formEnctype: FormEncoding | undefined;
  /** Instead of the `method` of the form. */
  formMethod: "get" | "post" | "dialog" | undefined;
  /** Whether the browser doesn't check the fields first. */
  formNoValidate: boolean;
  /** Where the answer opens, instead of the `target` of the form. */
  get formTarget(): OpeningTarget;
  set formTarget(value: OpeningTarget | undefined);
}

/** A field with several lines. */
export interface ITextareaElement extends IElement<"textarea">, ITextFieldProperties {
  value: string;
  /** How many characters a line shows. */
  cols: number | undefined;
  /** How many lines it shows. */
  rows: number | undefined;
  /** Whether the form gets the new lines that only the width makes. */
  wrap: "soft" | "hard";
}

/** A list to choose from. */
export interface ISelectElement extends IElement<"select">, IFieldProperties {
  /** The value of the chosen option, or an empty string. With `multiple`, of the first one. */
  value: string;
  /** What the browser can fill it with, e.g. `"country"`. */
  autocomplete: Autocomplete | undefined;
  /** Whether several options can be chosen. */
  multiple: boolean;
  /** How many options it shows. */
  size: number | undefined;
}

/** One choice of a "select". */
export interface IOptionElement extends IElement<"option"> {
  /** Its text, when it has no value of its own. */
  value: string;
  /** What the list shows: its text, when it has no label of its own. */
  get label(): string;
  set label(value: string | undefined);
  disabled: boolean;
}

/** A group of options. */
export interface IOptgroupElement extends IElement<"optgroup"> {
  /** What the list shows above the group. */
  get label(): string;
  set label(value: string | undefined);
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

/** An element with nothing more than the others. */
export interface IPlainElement<TKind extends PlainElementKind = PlainElementKind> extends IElement<
  TKind,
  IPlainElement<TKind>
> {}

type PlainElements = { readonly [K in PlainElementKind]: IPlainElement<K> };

/**
 * The element of each kind. Kinds are the HTML tag names, but for "checkbox" and "radio", which are
 * inputs in HTML.
 */
export interface WebPageElements extends PlainElements {
  readonly a: ILinkElement;
  readonly area: IAreaElement;
  readonly audio: IMediaElement<"audio">;
  readonly blockquote: IQuoteElement<"blockquote">;
  readonly button: IButtonElement;
  readonly canvas: ICanvasElement;
  readonly checkbox: ICheckboxElement;
  readonly col: ITableColumnElement<"col">;
  readonly colgroup: ITableColumnElement<"colgroup">;
  readonly data: IDataElement;
  readonly del: IEditElement<"del">;
  readonly details: IDetailsElement;
  readonly dialog: IOpenableElement<"dialog">;
  readonly embed: IEmbedElement;
  readonly fieldset: IFieldsetElement;
  readonly form: IFormElement;
  readonly iframe: IFrameElement;
  readonly img: IImageElement;
  readonly input: IInputElement;
  readonly ins: IEditElement<"ins">;
  readonly label: ILabelElement;
  readonly li: IListItemElement;
  readonly map: IMapElement;
  readonly meter: IMeterElement;
  readonly object: IObjectElement;
  readonly ol: IOrderedListElement;
  readonly optgroup: IOptgroupElement;
  readonly option: IOptionElement;
  readonly output: IOutputElement;
  readonly progress: IProgressElement;
  readonly q: IQuoteElement<"q">;
  readonly radio: IRadioElement;
  readonly select: ISelectElement;
  readonly source: ISourceElement;
  readonly td: ITableCellElement<"td">;
  readonly textarea: ITextareaElement;
  readonly th: ITableHeaderElement;
  readonly time: ITimeElement;
  readonly track: ITrackElement;
  readonly video: IVideoElement;
}

/** Each kind of element. */
export type ElementKind = keyof WebPageElements;

/** Each kind of element that the code can create: every one but the body. */
export type CreatableElementKind = Exclude<ElementKind, "body">;

/** An input with its type, as `create()` takes it and as a selector finds it. */
export type TypedInput<TType extends InputType = InputType> =
  | `input[type='${TType}']`
  | `input[type="${TType}"]`;

type TypedInputs = {
  readonly [T in InputType as TypedInput<T>]: IInputElement<T>;
};

/** The type of an input when the code doesn't say it. "number" has to be said. */
export type TextInputType = Exclude<InputType, "number">;

/** The element of each kind, and of each type of input. */
export interface SelectableElements extends WebPageElements, TypedInputs {
  /** An input that the code found or created without saying its type. */
  readonly textInput: IInputElement<TextInputType>;
  readonly any: AnyElement;
}

/** What gives a type to each kind of element. */
export type ElementMap = { readonly [K in keyof SelectableElements]: unknown };

/** An element of any kind: testing its `kind` tells which one. */
export type AnyElement = WebPageElements[ElementKind];

// ------------------------------------------------------------------ the page

/** Says which element to find. */
export interface IElementId {
  readonly id: string;
}

/** Which element of a map a selector with an id finds. */
type FoundKey<K> = K extends "input" ? "textInput" : K;

/** Finds and creates elements. */
export interface IElementSource<TElements extends ElementMap = SelectableElements> {
  /**
   * The element with this id, e.g. `get("button", { id: "save" })`. It takes any id, even one that a
   * selector can't have, such as "a.b" or "1".
   * @throws {Error} If it is missing, or of another kind or type.
   * @throws {TypeError} If `kind` is unknown, or the id is not a string or is empty.
   */
  get<K extends ElementKind | TypedInput>(
    kind: K,
    by: IElementId,
  ): TElements[FoundKey<K> & keyof TElements];
  /**
   * The element with this kind and id, e.g. `get("button#save")`, or
   * `get("input#age[type='number']")` for an input.
   * @throws {Error} If it is missing, or of another kind or type.
   * @throws {TypeError} If `selector` is not one that `ElementIdSelector` accepts.
   */
  get<S extends string>(
    selector: ElementIdSelector<S>,
  ): TElements[FoundKey<SelectedKind<S>> & keyof TElements];
  /**
   * Every element of this kind, in page order, or an empty list. The list doesn't change
   * afterwards. `filter` keeps only those that have some classes and attributes.
   * @throws {TypeError} If `kind` is unknown, or `filter` has a wrong class or attribute.
   */
  getAll<K extends ElementKind>(kind: K, filter?: IElementFilter): readonly TElements[K][];
  /**
   * Every element that a CSS selector finds, in page order, or an empty list, e.g.
   * `getAll("ul#tasks > li.done")` or `getAll("input[required], textarea")`.
   * @throws {TypeError} If `selector` is not one that `ElementSelector` accepts.
   */
  getAll<S extends string>(selector: ElementSelector<S>): readonly TElements[SelectedKind<S>][];
  /**
   * A new element, which is not on the page until it is added, e.g.
   * `create("li", { class: "task" }, (task) => task.withText("Buy bread"))`. Both the attributes and
   * the function are optional.
   * @throws {TypeError} If any of it is wrong, or `kind` is "body".
   */
  create<K extends NewElementKind>(
    kind: K,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  create<K extends NewElementKind>(
    kind: K,
    attributes: ElementAttributes<K> | undefined,
    configure?: (element: ElementBuilder<K>) => void,
  ): TElements[NewElementKey<K>];
  /** The same, from an object, e.g. `create({ kind: "li", content: ["Buy bread"] })`. */
  create<TDeclaration extends ElementDeclaration>(
    declaration: TDeclaration,
  ): TElements[NewElementKey<TDeclaration["kind"]>];
}

/** A web page: what to inject in the code that uses one. */
export interface IWebPageProvider<TElements extends ElementMap = SelectableElements>
  extends IElementSource<TElements>, IPageEventReceiver<undefined, TElements> {
  /**
   * Where to add what has no other parent.
   * @throws {Error} If the browser hasn't read the body yet: load the code as a module.
   */
  readonly body: TElements["body"];
}
