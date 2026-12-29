import { ancestryOf } from "./ancestry.ts";
import type { IDomElement } from "./dom.ts";
import { readAttribute } from "./held-attributes.ts";
import { kindOf } from "./kinds.ts";
import type { INativeDocument, INativeElement, INativeEvent, INativeField } from "./native-dom.ts";
import type { Continuation } from "./swap.ts";

/** The nearest element with an id, from `dom` up. */
function findNamed(dom: IDomElement): IDomElement | undefined {
  for (const one of ancestryOf(dom)) if (readAttribute(one, "id")) return one;
  return undefined;
}

/** What continues, at `released`, the click that began on `pressed` in an older version. */
function findContinued(pressed: IDomElement, released: IDomElement): INativeElement | undefined {
  const from = findNamed(pressed);
  if (from === undefined) return undefined;
  const id = readAttribute(from, "id");
  const to = Array.from(ancestryOf(released)).find((one) => readAttribute(one, "id") === id);
  return to !== undefined && kindOf(to) === kindOf(from) ? (to as INativeElement) : undefined;
}

function copySelected(from: INativeField, to: INativeField): void {
  const chosen = new Set(
    Array.from(from.options!)
      .filter(({ selected }) => selected)
      .map(({ value }) => value),
  );
  const options = Array.from(to.options!);
  // The new list may not have what the user chose: it then keeps its own choice.
  if (!options.some(({ value }) => chosen.has(value))) return;
  for (const option of options) option.selected = chosen.has(option.value);
}

function copyValue(from: INativeField, to: INativeField): void {
  if (from.options !== undefined) copySelected(from, to);
  // A page can't write the name of a file, but can give the files themselves.
  else if (from.getAttribute("type") === "file") to.files = from.files;
  else if (kindOf(from) === "checkbox" || kindOf(from) === "radio") to.checked = from.checked;
  else to.value = from.value;
}

/** What the user did on the page, for a swap not to lose it. */
export class NativeUserInput {
  readonly #document: INativeDocument;
  /** The fields that the user changed. */
  readonly #changed = new WeakSet<IDomElement>();
  /** Those whose "change" event hasn't come yet. */
  readonly #unfinished = new WeakSet<IDomElement>();
  /** Those of a new version, for which the browser doesn't know that it has to send it. */
  readonly #continued = new WeakSet<IDomElement>();
  readonly #replaced = new WeakSet<IDomElement>();
  #pressed: IDomElement | undefined;

  constructor(document: INativeDocument) {
    this.#document = document;
    const listen = (type: string, listener: (dom: INativeElement, event: INativeEvent) => void) =>
      document.addEventListener(
        type,
        (event) => listener(event.target as INativeElement, event),
        true,
      );
    listen("input", (dom) => {
      this.#changed.add(dom);
      this.#unfinished.add(dom);
    });
    listen("change", (dom) => this.#forget(dom));
    listen("blur", (dom) => this.#sendChange(dom));
    listen("mousedown", (dom, { button }) => {
      if (button === 0) this.#pressed = dom;
    });
    listen("mouseup", (dom, event) => {
      if (event.button === 0) this.#finishClick(dom, event);
    });
  }

  /** Remembers that `dom` was replaced by a new version. */
  replace(dom: IDomElement): void {
    this.#replaced.add(dom);
  }

  /** Gives to each field of the new version what the user did in the old one. */
  carry(olds: readonly INativeField[], continued: Continuation<INativeField>): void {
    for (const from of olds.filter((dom) => this.#changed.has(dom))) {
      const to = continued(from);
      if (to !== undefined) this.#carryField(from, to);
    }
  }

  #carryField(from: INativeField, to: INativeField): void {
    copyValue(from, to);
    this.#changed.add(to);
    if (!this.#unfinished.has(from)) return;
    this.#unfinished.add(to);
    this.#continued.add(to);
  }

  #forget(dom: IDomElement): void {
    this.#unfinished.delete(dom);
    this.#continued.delete(dom);
  }

  /** The user leaves `dom`: the browser has sent "change" already, if it was to send one. */
  #sendChange(dom: INativeElement): void {
    if (!this.#continued.has(dom)) return;
    const { Event } = this.#document.defaultView;
    dom.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #wasReplaced(dom: IDomElement | undefined): dom is IDomElement {
    if (dom === undefined || dom.isConnected) return false;
    return Array.from(ancestryOf(dom)).some((one) => this.#replaced.has(one));
  }

  #finishClick(released: INativeElement, event: INativeEvent): void {
    const pressed = this.#pressed;
    this.#pressed = undefined;
    const clicked = this.#wasReplaced(pressed) ? findContinued(pressed, released) : undefined;
    if (clicked !== undefined) this.#clickOn(clicked, event);
  }

  /** Sends the click that the browser doesn't, as it began on an element that is gone. */
  #clickOn(clicked: INativeElement, event: INativeEvent): void {
    const view = this.#document.defaultView;
    const { clientX, clientY, ctrlKey, altKey, shiftKey, metaKey } = event;
    const init = { clientX, clientY, ctrlKey, altKey, shiftKey, metaKey };
    // Firefox may send one to what contains both elements.
    const stop = (click: INativeEvent): void => click.stopImmediatePropagation();
    view.addEventListener("click", stop, true);
    view.setTimeout(() => {
      view.removeEventListener("click", stop, true);
      if (clicked.matches(":disabled")) return;
      const all = { ...init, bubbles: true, cancelable: true, composed: true, detail: 1 };
      clicked.dispatchEvent(new view.MouseEvent("click", all));
    }, 0);
  }
}
