import type { IAddonHost } from "./addon.ts";
import type { IModifiers, IPosition, PointerButton } from "./event-types.ts";
import type { Shortcut } from "./shortcut-types.ts";
import type {
  ElementKind,
  IElementOnPage,
  IWebPageProvider,
  SelectableElements,
  TypedInput,
} from "./types.ts";

/** What came out of an action of the actor. */
export interface IActionResult {
  /** Whether the code called `skipBrowserAction()` on the event. */
  readonly isBrowserActionSkipped: boolean;
}

/** How the actor moves the pointer or clicks. */
export interface IPointerOptions {
  /** Where, in pixels. Default: where the pointer already is. */
  readonly position?: Partial<IPosition>;
  /** The keys that the actor holds, e.g. `{ shift: true }`. Default: none. */
  readonly modifiers?: Partial<IModifiers>;
}

/** A button of the pointer: an `"extra"` one also needs its number. */
export type PointerButtonChoice =
  | {
      /** Default: `"primary"`. */
      readonly button?: Exclude<PointerButton, "extra">;
      readonly buttonNumber?: undefined;
    }
  | {
      readonly button: "extra";
      /** 4 or more: the first three buttons have a name. */
      readonly buttonNumber: number;
    };

/** How the actor presses or releases a button of the pointer. */
export type PointerButtonOptions = IPointerOptions & PointerButtonChoice;

/**
 * What the actor does where the focus or the pointer is. Every listener has run when a method
 * returns, and an error that one throws goes up to the test.
 */
export interface IPageActor {
  /**
   * Presses the keys, then releases them, on the element with the focus, or on the body. This only
   * sends events, and writes nothing in a field: see `type`.
   * @throws {TypeError} If `shortcut` is not one.
   */
  readonly press: (shortcut: Shortcut) => IActionResult;
  /**
   * Moves the pointer. As there is no layout, it stays on the same element, the body at first: use
   * the `actor` of another element to move it there, which it then enters.
   */
  readonly pointerMove: (options?: IPointerOptions) => IActionResult;
  /**
   * Releases the button of the pointer. After `pointerDown`, this is a click on what contains both
   * elements.
   */
  readonly pointerUp: (options?: PointerButtonOptions) => IActionResult;
}

/** What the actor does on one element. Each method throws an `Error` if it isn't on the page. */
export interface IElementActor extends IPageActor {
  /**
   * Gives the focus to the element, then presses and releases the keys. This only sends events, and
   * writes nothing in a field: see `type`.
   * @throws {Error} If the element can't have the focus.
   * @throws {TypeError} If `shortcut` is not one.
   */
  readonly press: (shortcut: Shortcut) => IActionResult;
  /**
   * Presses and releases the primary button of the pointer. This gives the focus, checks a checkbox,
   * goes from a label to its field, and opens or closes a "details" from its "summary". A disabled
   * element has no click.
   */
  readonly click: (options?: IPointerOptions) => IActionResult;
  /** Presses a button of the pointer, which gives the focus. */
  readonly pointerDown: (options?: PointerButtonOptions) => IActionResult;
}

/** What the actor does on a field. */
export interface ITextFieldActor extends IElementActor {
  /**
   * Gives the focus to the field, then types at the end of its value, one character after the
   * other. A new line is the Enter key.
   * @throws {Error} If the field is disabled.
   */
  readonly type: (text: string) => void;
}

/** What the actor does on a "select". */
export interface ISelectActor extends IElementActor {
  /**
   * Gives the focus to the list, then chooses the option with this value.
   * @throws {Error} If the list is disabled, or has no such option, or it is disabled.
   */
  readonly selectOption: (value: string) => void;
}

/** What the actor can do on each kind of element. */
export type ElementActor<K extends ElementKind | TypedInput = ElementKind> = K extends
  | "input"
  | "textarea"
  | TypedInput
  ? ITextFieldActor
  : K extends "select"
    ? ISelectActor
    : IElementActor;

/** An element of a manual page: the same as in production, and what the actor does on it. */
export type ManualElement<
  K extends ElementKind | TypedInput = ElementKind,
  TElement = SelectableElements[K],
> = {
  readonly actor: ElementActor<K>;
} & IElementOnPage<ManualElement<K, TElement>, ManualElements> &
  // Last: the methods above are the ones to use.
  TElement;

/** The element of each kind, and of each type of input, on a manual page. */
export type ManualElements = {
  readonly [K in ElementKind | TypedInput]: ManualElement<K>;
} & {
  readonly textInput: ManualElement<"input", SelectableElements["textInput"]>;
  readonly any: ManualElement;
};

/** A page in memory, whose actor is the test. */
export interface IManualWebPageProvider extends IWebPageProvider<ManualElements> {
  readonly actor: IPageActor;
}

/** What an addon gets of a manual provider. */
export interface IManualAddonHost extends IAddonHost {
  readonly mode: "manual";
  readonly page: IManualWebPageProvider;
}
