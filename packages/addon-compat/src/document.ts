import type { IAddonHost, IDomDocument, IDomElement } from "@solidora/web-page";
import { type CompatListener, type CompatOptions, type IEventSender, Listeners } from "./events.ts";
import { Finder, type OfElement } from "./finder.ts";
import { withGaps } from "./gap.ts";

/** What each mode gives to the code. */
export interface ITranslation {
  readonly of: OfElement;
  /** Gives an event of core's document to the listeners of the code. */
  readonly events: IEventSender;
}

/** `document`, on core's one: the same code in both modes. */
class CompatDocument extends Finder {
  readonly #dom: IDomDocument;
  readonly #of: OfElement;
  readonly #listeners: Listeners;
  readonly nodeType = 9;

  constructor({ document: dom, isWaiting }: IAddonHost, { of, events }: ITranslation) {
    // As core does, it leaves out a version that `prepareSwap()` made and that waits.
    const getElementsByTagName = (name: string): readonly IDomElement[] =>
      Array.from(dom.getElementsByTagName(name)).filter((one) => !isWaiting(one));
    super({ getElementsByTagName }, of);
    this.#dom = dom;
    this.#of = of;
    this.#listeners = new Listeners(dom, events);
  }

  #orNull(dom: IDomElement | null): Element | null {
    return dom && this.#of(dom);
  }

  get body(): Element | null {
    return this.#orNull(this.#dom.body);
  }

  get activeElement(): Element | null {
    return this.#orNull(this.#dom.activeElement);
  }

  getElementById(id: string): Element | null {
    return this.#orNull(this.#dom.getElementById(id));
  }

  createElement(name: string): Element {
    return this.#of(this.#dom.createElement(String(name).toLowerCase()));
  }

  addEventListener(type: string, listener: CompatListener, options?: CompatOptions): void {
    this.#listeners.add(type, listener, options);
  }

  removeEventListener(
    type: string,
    listener: CompatListener,
    options?: EventListenerOptions | boolean,
  ): void {
    this.#listeners.remove(type, listener, options);
  }
}

/** The document of the code, on the one of `host`: what it doesn't have throws. */
export const createCompatDocument = (host: IAddonHost, translation: ITranslation): Document =>
  withGaps(new CompatDocument(host, translation), "the document") as unknown as Document;
