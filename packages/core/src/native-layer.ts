import { allIn } from "./held-attributes.ts";
import type { IBox, INativeDocument, INativeElement, IStyles } from "./native-dom.ts";

/** Sets inline styles over all others. Returns what puts back those that were there. */
function overrideStyles(dom: INativeElement, styles: Readonly<Record<string, string>>): () => void {
  const { style } = dom;
  const hadStyles = dom.getAttribute("style") !== null;
  const before = Object.keys(styles).map(
    (name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const,
  );
  for (const [name, value] of Object.entries(styles)) style.setProperty(name, value, "important");
  return () => {
    for (const [name, value, priority] of before) style.setProperty(name, value, priority);
    if (!hadStyles && dom.getAttribute("style") === "") dom.removeAttribute("style");
  };
}

/** Transparent for the user, but not for the browser: at 0, it may draw nothing in advance. */
const TRANSPARENT = { opacity: "0.001", transition: "none" };

const CONCEALED = { ...TRANSPARENT, "will-change": "opacity", "pointer-events": "none" };

const isClose = (a: number, b: number): boolean => Math.abs(a - b) < 0.5;

/** Where the page continues after an element. */
interface ISurroundings {
  readonly end: number;
  readonly height: number;
}

/** A new version of an element, drawn at the same place, that the user can't see yet. */
export class NativeLayer {
  readonly #document: INativeDocument;
  readonly #current: INativeElement;
  readonly #next: INativeElement;
  readonly #isInert: boolean;
  /** What puts back each style, the last one first. */
  readonly #restores: (() => void)[] = [];
  /** Gives its own height to the new version. */
  #resize!: () => void;
  /** The height of the new version, once it is shown. */
  #height = 0;

  constructor(document: INativeDocument, current: INativeElement, next: INativeElement) {
    this.#document = document;
    this.#current = current;
    this.#next = next;
    this.#isInert = next.getAttribute("inert") !== null;
  }

  #override(dom: INativeElement, styles: Readonly<Record<string, string>>): void {
    this.#restores.unshift(overrideStyles(dom, styles));
  }

  #lengthOf(name: string): number {
    const styles = this.#document.defaultView.getComputedStyle(this.#next);
    return Number.parseFloat(styles.getPropertyValue(name)) || 0;
  }

  /** Measured from the parent: the page may scroll meanwhile. */
  #readSurroundings(): ISurroundings {
    const parent = this.#current.parentElement!;
    const { top, bottom, height } = parent.getBoundingClientRect();
    const others = [this.#next, this.#current].map((dom) => dom.nextElementSibling);
    const follower = others.find((dom) => dom !== null && dom !== this.#next);
    return { end: (follower?.getBoundingClientRect().top ?? bottom) - top, height };
  }

  #readBoxes(): readonly [current: IBox, next: IBox] {
    return [this.#current.getBoundingClientRect(), this.#next.getBoundingClientRect()];
  }

  /**
   * Puts the new version over the old one, without moving anything else. Returns whether it could:
   * what contains them may place its content in another way, such as in a row.
   */
  place(): boolean {
    const before = this.#readSurroundings();
    const { top, height } = this.#current.getBoundingClientRect();
    this.#next.setAttribute("inert", "");
    this.#override(this.#next, CONCEALED);
    // On a layer of its own, the browser hides it without drawing the page again.
    if (!this.#isStacked()) this.#override(this.#current, { "will-change": "opacity" });
    this.#current.after(this.#next);
    this.#fixHeight(height);
    // The margins of two elements may be one: a try can then miss by as much.
    this.#alignWith(top);
    this.#alignWith(top);
    this.#cancelRoom(before);
    return this.#isInPlace(before);
  }

  /** Whether something in the old version may be above the rest of the page: a layer would end it. */
  #isStacked(): boolean {
    const { defaultView: view } = this.#document;
    return allIn(this.#current).some(
      (dom) => view.getComputedStyle(dom).getPropertyValue("z-index") !== "auto",
    );
  }

  /** Until it is shown, the new version is as high as the old one, whatever it contains. */
  #fixHeight(height: number): void {
    this.#height = this.#next.getBoundingClientRect().height;
    const own = this.#document.defaultView.getComputedStyle(this.#next);
    this.#resize = overrideStyles(this.#next, {
      height: `${Math.max(0, height - this.#readFrame(own))}px`,
      "min-height": "0",
      "max-height": "none",
      // One that scrolls already is as high as it says.
      ...(own.getPropertyValue("overflow-y") === "visible" && { overflow: "clip" }),
    });
  }

  /** The height of the borders and of the padding, when they are not in the height. */
  #readFrame(own: IStyles): number {
    if (own.getPropertyValue("box-sizing") === "border-box") return 0;
    return ["border-top-width", "padding-top", "padding-bottom", "border-bottom-width"]
      .map((name) => this.#lengthOf(name))
      .reduce((sum, length) => sum + length, 0);
  }

  /** Moves the new version to `top`. */
  #alignWith(top: number): void {
    const shift = top - this.#next.getBoundingClientRect().top;
    if (isClose(shift, 0)) return;
    const margin = `${this.#lengthOf("margin-top") + shift}px`;
    this.#override(this.#next, { "margin-top": margin });
  }

  /** Moves back what follows, with a margin that cancels the room that the new version takes. */
  #cancelRoom(before: ISurroundings): void {
    const room = this.#readSurroundings().end - before.end;
    const margin = `${this.#lengthOf("margin-bottom") - room}px`;
    const resize = this.#resize;
    const restore = overrideStyles(this.#next, { "margin-bottom": margin });
    this.#resize = () => {
      restore();
      resize();
    };
  }

  #isInPlace(before: ISurroundings): boolean {
    const after = this.#readSurroundings();
    const [current, next] = this.#readBoxes();
    const shifts = [
      after.end - before.end,
      after.height - before.height,
      current.top - next.top,
      current.left - next.left,
    ];
    return shifts.every((shift) => isClose(shift, 0));
  }

  /**
   * Exchanges what the user sees, and the ids with `exchangeIds`. The rest is left for `release()`,
   * as it takes longer.
   */
  show(exchangeIds: () => void): void {
    const { top, height } = this.#current.getBoundingClientRect();
    if (!isClose(height, this.#height)) this.#resize();
    exchangeIds();
    this.#override(this.#current, TRANSPARENT);
    this.#next.style.setProperty("opacity", "1", "important");
    this.#keepHeight(height);
    this.#alignWith(top);
  }

  /** Without its ids, the old version may have another height: the CSS can use them. */
  #keepHeight(height: number): void {
    if (isClose(this.#current.getBoundingClientRect().height, height)) return;
    this.#override(this.#current, {
      "box-sizing": "border-box",
      height: `${height}px`,
      "min-height": "0",
      "max-height": "none",
      overflow: "clip",
    });
  }

  /** Lets the user act on the new version, and gives back its own styles. */
  release(): void {
    this.#resize();
    if (!this.#isInert) this.#next.removeAttribute("inert");
    for (const restore of this.#restores.splice(0)) restore();
  }
}
