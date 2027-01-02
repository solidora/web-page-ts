import type { IDomElement, IDomEventTarget } from "./dom.ts";
import type { ISize } from "./event-types.ts";

/** What the user selected. */
export interface ISelected {
  readonly text: string;
  /** The element of the DOM that contains all of it, or `undefined` when nothing is selected. */
  readonly holder: IDomElement | undefined;
}

/** What shows the document of a page. */
export interface IPageView {
  /** What gets the events of the window. */
  readonly window: IDomEventTarget;
  /** The size of the part that shows the page. */
  readonly size: ISize;
  readonly isVisible: boolean;
  readonly selected: ISelected;
  /** Calls `tell` each time that `dom` has another size. Returns what stops it. */
  readonly observeSize: (dom: IDomElement, tell: (size: ISize) => void) => () => void;
}

export const NOTHING_SELECTED: ISelected = Object.freeze({ text: "", holder: undefined });
