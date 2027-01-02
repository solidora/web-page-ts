import { isElement } from "./ancestry.ts";
import type { IDomElement } from "./dom.ts";
import type { ISize } from "./event-types.ts";
import type {
  INativeBoxSize,
  INativeDocument,
  INativeElement,
  INativeField,
  INativeSelection,
  INativeWindow,
} from "./native-dom.ts";
import { type IPageView, type ISelected, NOTHING_SELECTED } from "./view.ts";

/** What is selected in `field`, if it is one with a text. */
function readField(field: INativeField | null): ISelected | undefined {
  const { selectionStart: start, selectionEnd: end } = field ?? {};
  if (typeof start !== "number" || start === end) return undefined;
  return { text: field!.value.slice(start, end as number), holder: field! };
}

/** What is selected on the page. A frame that isn't shown has no selection. */
function readSelection(selection: INativeSelection | null): ISelected {
  const text = String(selection ?? "");
  if (text === "") return NOTHING_SELECTED;
  const holder = selection!.getRangeAt(0).commonAncestorContainer;
  return { text, holder: isElement(holder) ? holder : holder.parentElement! };
}

const sizeOf = ({ inlineSize, blockSize }: INativeBoxSize, isVertical: boolean): ISize => {
  const [width, height] = isVertical ? [blockSize, inlineSize] : [inlineSize, blockSize];
  return Object.freeze({ width, height });
};

/** Whether both are the same, but for the rounding of a browser. */
const isAbout = (size: ISize, width: number, height: number): boolean =>
  Math.abs(size.width - width) < 1 && Math.abs(size.height - height) < 1;

/** The window of a browser. */
export class NativeView implements IPageView {
  readonly #document: INativeDocument;

  constructor(document: INativeDocument) {
    this.#document = document;
  }

  get window(): INativeWindow {
    return this.#document.defaultView;
  }

  get size(): ISize {
    const { innerWidth, innerHeight } = this.window;
    return Object.freeze({ width: innerWidth, height: innerHeight });
  }

  get isVisible(): boolean {
    return this.#document.visibilityState === "visible";
  }

  get selected(): ISelected {
    const { activeElement } = this.#document;
    return readField(activeElement) ?? readSelection(this.#document.getSelection());
  }

  readonly observeSize = (dom: IDomElement, tell: (size: ISize) => void): (() => void) => {
    const { offsetWidth, offsetHeight } = dom as INativeElement;
    let isKnown = false;
    const observer = new this.window.ResizeObserver(([{ borderBoxSize }]) => {
      const { writingMode } = this.window.getComputedStyle(dom);
      const size = sizeOf(borderBoxSize[0], !writingMode.startsWith("horizontal"));
      // A browser first says the size that the element already had.
      const isNews = isKnown || !isAbout(size, offsetWidth, offsetHeight);
      isKnown = true;
      if (isNews) tell(size);
    });
    observer.observe(dom, { box: "border-box" });
    return () => observer.disconnect();
  };
}
