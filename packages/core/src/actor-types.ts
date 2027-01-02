import type { IAddonHost } from "./addon.ts";
import type { IKindsOfEvents, IModifiers, IPosition, ISize, PointerButton } from "./event-types.ts";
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

/** What came out of the actor who leaves the page. */
export interface ILeavingResult {
  /** Whether the code called `askToConfirm()`: a browser would then ask. */
  readonly isConfirmationAsked: boolean;
}

/** What goes with the action of an `{ action, with }`, and what comes out of it. */
interface IActionShape<TWith, TResult> {
  readonly input: TWith;
  readonly result: TResult;
}

interface IRequired<T> {
  readonly with: T;
}

interface IOptional<T> {
  readonly with?: T;
}

type Nothing = IOptional<undefined>;

/**
 * What the actor can do. On an element, each action throws an `Error` if this one isn't on the
 * page.
 */
export interface IActions {
  /**
   * Presses and releases the primary button of the pointer. This gives the focus, checks a checkbox,
   * goes from a label to its field, and opens or closes a "details" from its "summary". A disabled
   * element has no click.
   */
  readonly click: IActionShape<IOptional<IPointerOptions>, IActionResult>;
  /**
   * Presses the keys, then releases them. An element gets the focus first, and throws an `Error` if
   * it can't have it. On the page, the keys go to the element with the focus, or to the body. This
   * only sends events, and writes nothing in a field: see `type`.
   */
  readonly press: IActionShape<IRequired<Shortcut>, IActionResult>;
  /**
   * Gives the focus to the field, then types at the end of its value, one character after the
   * other. A new line is the Enter key. Throws an `Error` if the field is disabled.
   */
  readonly type: IActionShape<IRequired<string>, undefined>;
  /**
   * Gives the focus to the list, then chooses the option with this value. Throws an `Error` if the
   * list is disabled, or has no such option, or it is disabled.
   */
  readonly selectOption: IActionShape<IRequired<string>, undefined>;
  /**
   * Selects a text of the element, or of the value of a field: all of it by default. Typing, or
   * pressing the pointer, then selects nothing, but on a button, a link, a checkbox, a radio button
   * or a "select", which keep what is selected. Throws an `Error` if the element hasn't this text.
   */
  readonly selectText: IActionShape<IOptional<string>, undefined>;
  /** Presses a button of the pointer, which gives the focus. */
  readonly pointerDown: IActionShape<IOptional<PointerButtonOptions>, IActionResult>;
  /**
   * Releases the button of the pointer. After `pointerDown`, this is a click on what contains both
   * elements.
   */
  readonly pointerUp: IActionShape<IOptional<PointerButtonOptions>, IActionResult>;
  /**
   * Moves the pointer. As there is no layout, the page leaves it on the same element, the body at
   * first: use the `actor` of another element to move it there, which it then enters.
   */
  readonly pointerMove: IActionShape<IOptional<IPointerOptions>, IActionResult>;
  /** Takes the pointer off the page. Its next move comes back on the body. */
  readonly pointerLeave: IActionShape<IOptional<IPointerOptions>, undefined>;
  /**
   * Gives another size to the part of the browser that shows the page, 1024 by 768 pixels at first,
   * or to an element, for which a browser would have many reasons: there is no layout here. The same
   * size again does nothing.
   */
  readonly resize: IActionShape<IRequired<ISize>, undefined>;
  /** What the element shows has come: nothing is loaded in memory. */
  readonly load: IActionShape<Nothing, undefined>;
  /** What the element shows is missing. */
  readonly failToLoad: IActionShape<Nothing, undefined>;
  /** Hides the page, e.g. by choosing another tab. */
  readonly hide: IActionShape<Nothing, undefined>;
  /** Shows the page again. */
  readonly show: IActionShape<Nothing, undefined>;
  /** Asks to leave the page, which stays there for the test. */
  readonly leave: IActionShape<Nothing, ILeavingResult>;
}

/** The name of something that the actor can do. */
export type ActionName = keyof IActions;

/** What `perform` takes, e.g. `{ action: "type", with: "Ada" }`. */
export type Action<N extends ActionName = ActionName> = N extends ActionName
  ? { readonly action: N } & IActions[N]["input"]
  : never;

/** What comes out of an action: `undefined` for most of those that send no event of their own. */
export type ResultOf<N extends ActionName> = IActions[N]["result"];

/** What the actor can do on the whole page. */
export type PageActionName =
  | "press"
  | "pointerMove"
  | "pointerUp"
  | "pointerLeave"
  | "resize"
  | "hide"
  | "show"
  | "leave";

/** What the actor can do on each kind of element. */
export type ElementActionName<K extends ElementKind | TypedInput> =
  | "click"
  | "press"
  | "selectText"
  | "pointerDown"
  | "pointerMove"
  | "pointerUp"
  | "resize"
  | (K extends "input" | "textarea" | TypedInput ? "type" : never)
  | (K extends "select" ? "selectOption" : never)
  | (K extends IKindsOfEvents["loaded"] ? "load" : never)
  | (K extends IKindsOfEvents["loadFailed"] ? "failToLoad" : never);

/** Only for the types: no actor has it. */
declare const ACTIONS: unique symbol;

/** What an actor can do. For a union of actors, this is what all of them can do. */
type ActionsOf<TActor> = [TActor] extends [
  { readonly [ACTIONS]?: (action: infer TName extends ActionName) => void },
]
  ? TName
  : never;

/** The same for every actor, so that a union of them has it too. */
interface IPerformer {
  /**
   * Does `action`, and returns what came out of it. Every listener has run by then, and an error
   * that one throws goes up to the test.
   * @throws {Error} If the actor can't do it now, e.g. on a disabled field.
   * @throws {TypeError} If this isn't an action, or what goes `with` it isn't right.
   * @example
   * field.actor.perform({ action: "type", with: "Ada" });
   */
  perform<TActor, N extends ActionsOf<TActor>>(this: TActor, action: Action<N>): ResultOf<N>;
  /**
   * Does the actions of the list, one after the other, and returns what came out of each. When one
   * throws, those before it are done and those after it aren't.
   * @example
   * field.actor.perform([{ action: "type", with: "Ada" }, { action: "press", with: "Enter" }]);
   */
  perform<TActor, const TNames extends readonly ActionsOf<TActor>[]>(
    this: TActor,
    actions: { readonly [I in keyof TNames]: Action<TNames[I]> },
  ): { readonly [I in keyof TNames]: ResultOf<TNames[I]> };
}

/**
 * The actor, where it can do these actions: a function that only types takes an `IActor<"type">`.
 */
export interface IActor<in TName extends ActionName> extends IPerformer {
  readonly [ACTIONS]?: (action: TName) => void;
}

/** The actor for the whole page, where the focus or the pointer is. */
export type PageActor = IActor<PageActionName>;

/** The actor on each kind of element. */
export type ElementActor<K extends ElementKind | TypedInput = ElementKind> = K extends
  | ElementKind
  | TypedInput
  ? IActor<ElementActionName<K>>
  : never;

/** An element of a manual page: the same as in production, and what the actor does on it. */
export type ManualElement<
  K extends ElementKind | TypedInput = ElementKind,
  TElement = SelectableElements[K],
> = {
  readonly actor: ElementActor<K>;
} & IElementOnPage<ManualElement<K, TElement>, ManualElements, K> &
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
  readonly actor: PageActor;
}

/** What an addon gets of a manual provider. */
export interface IManualAddonHost extends IAddonHost {
  readonly mode: "manual";
  readonly page: IManualWebPageProvider;
}
