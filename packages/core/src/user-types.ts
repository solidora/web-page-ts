import type {
  CreatableElementKind,
  ElementKind,
  IElementFilter,
  IElementId,
  IModifierKeys,
  IPointerPosition,
  IPreparedSwap,
  IWebPageProvider,
  SelectableElements,
  TypedInput,
} from "./types.ts";
import type { ElementIdSelector, ElementSelector, SelectedKind } from "./selector-types.ts";
import type { Shortcut } from "./shortcut-types.ts";

/** What came out of an action of the user. */
export interface IUserActionResult {
  /** Whether the code called `preventDefault()` on the event. */
  readonly defaultPrevented: boolean;
}

/** How the user moves the pointer or clicks. */
export interface IPointerOptions extends Partial<IPointerPosition>, Partial<IModifierKeys> {}

/** How the user presses or releases a button of the pointer. */
export interface IPointerButtonOptions extends IPointerOptions {
  /** 0, the default, is the main button, 1 the middle one, and 2 the secondary one. */
  readonly button?: number;
}

/**
 * What the user does where the focus or the pointer is. Every listener has run when a method
 * returns, and an error that one throws goes up to the test.
 */
export interface IPageUser {
  /**
   * Presses the keys, then releases them, on the element with the focus, or on the body. This only
   * sends events, and writes nothing in a field: see `type`.
   * @throws {TypeError} If `shortcut` is not one.
   */
  readonly press: (shortcut: Shortcut) => IUserActionResult;
  /**
   * Moves the pointer. As there is no layout, it stays on the same element, the body at first: use
   * the `user` of another element to move it there.
   */
  readonly pointerMove: (options?: IPointerOptions) => IUserActionResult;
  /**
   * Releases the button of the pointer. After `pointerDown`, this is a click on what contains both
   * elements.
   */
  readonly pointerUp: (options?: IPointerButtonOptions) => IUserActionResult;
}

/** What the user does on one element. Each method throws an `Error` if it isn't on the page. */
export interface IElementUser extends IPageUser {
  /**
   * Gives the focus to the element, then presses and releases the keys. This only sends events, and
   * writes nothing in a field: see `type`.
   * @throws {Error} If the element can't have the focus.
   * @throws {TypeError} If `shortcut` is not one.
   */
  readonly press: (shortcut: Shortcut) => IUserActionResult;
  /**
   * Presses and releases the main button of the pointer. This gives the focus, checks a checkbox
   * and goes from a label to its field. A disabled element has no click.
   */
  readonly click: (options?: IPointerOptions) => IUserActionResult;
  /** Presses a button of the pointer, which gives the focus. */
  readonly pointerDown: (options?: IPointerButtonOptions) => IUserActionResult;
}

/** What the user does on a field. */
export interface ITextFieldUser extends IElementUser {
  /**
   * Gives the focus to the field, then types at the end of its value, one character after the
   * other. A new line is the Enter key.
   * @throws {Error} If the field is disabled.
   */
  readonly type: (text: string) => void;
}

/** What the user does on a "select". */
export interface ISelectUser extends IElementUser {
  /**
   * Gives the focus to the list, then chooses the option with this value.
   * @throws {Error} If the list is disabled, or has no such option, or it is disabled.
   */
  readonly selectOption: (value: string) => void;
}

/** What the user can do on each kind of element. */
export type ElementUser<K extends ElementKind | TypedInput = ElementKind> = K extends
  | "input"
  | "textarea"
  | TypedInput
  ? ITextFieldUser
  : K extends "select"
    ? ISelectUser
    : IElementUser;

/** Finds elements that have a `user`. */
export interface IManualElementsGetter {
  /**
   * Every element of this kind inside, in page order, or an empty list. The list doesn't change
   * afterwards. `filter` keeps only those that have some classes and attributes.
   * @throws {TypeError} If `kind` is unknown, or `filter` has a wrong class or attribute.
   */
  getElements<K extends ElementKind>(kind: K, filter?: IElementFilter): readonly ManualElement<K>[];
  /**
   * Every element inside that a CSS selector finds, in page order, or an empty list, e.g.
   * `getElements("ul#tasks > li.done")` or `getElements("input[required], textarea")`. As in the
   * DOM, the first parts of the selector can be outside of this element.
   * @throws {TypeError} If `selector` is not one that `ElementSelector` accepts.
   */
  getElements<S extends string>(
    selector: ElementSelector<S>,
  ): readonly ManualElements[SelectedKind<S>][];
}

/** An element of a manual page: the same as in production, and what the user does on it. */
export type ManualElement<K extends ElementKind | TypedInput = ElementKind> = {
  readonly user: ElementUser<K>;
  closest<C extends ElementKind>(kind: C): ManualElement<C> | undefined;
  prepareSwap(
    prepare: (next: ManualElement<K>) => void | Promise<void>,
  ): Promise<IPreparedSwap<ManualElement<K>>>;
} & IManualElementsGetter &
  // Last: the methods above are the ones to use.
  SelectableElements[K];

/** The element of each kind, and of each type of input, on a manual page. */
export type ManualElements = { readonly [K in ElementKind | TypedInput]: ManualElement<K> };

/** A page in memory, whose user is the test. */
export interface IManualWebPageProvider extends IWebPageProvider {
  readonly getElement: {
    <K extends ElementKind>(kind: K, by: IElementId): ManualElement<K>;
    <S extends string>(selector: ElementIdSelector<S>): ManualElement<SelectedKind<S>>;
  };
  getElements<K extends ElementKind>(kind: K, filter?: IElementFilter): readonly ManualElement<K>[];
  getElements<S extends string>(
    selector: ElementSelector<S>,
  ): readonly ManualElements[SelectedKind<S>][];
  readonly createElement: <K extends CreatableElementKind | TypedInput>(
    kind: K,
  ) => ManualElement<K>;
  readonly body: ManualElement<"body">;
  readonly user: IPageUser;
}
