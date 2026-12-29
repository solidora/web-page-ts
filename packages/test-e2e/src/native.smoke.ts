// The native provider, from the package's main entry. Only browsers have a page: elsewhere the
// entry must load, and only create() throw.
import { createWebPageProvider } from "@solidora/web-page";
import { check, checkThrows, scenario } from "./scenario.ts";

interface IBrowserGlobals {
  readonly document?: {
    readonly activeElement: unknown;
    getElementById(id: string): { dispatchEvent(event: unknown): boolean };
  };
  setTimeout(callback: () => void, delay: number): unknown;
  readonly PointerEvent: new (type: string, init: object) => unknown;
  readonly KeyboardEvent: new (type: string, init: object) => unknown;
}

const browser = globalThis as unknown as IBrowserGlobals;

function checkPage({ document, PointerEvent, KeyboardEvent }: IBrowserGlobals): void {
  const page = createWebPageProvider().asNative().create();
  const form = page.createElement("form");
  const name = page.createElement("input");
  name.id = "smoke-name";
  name.value = "Ada";
  const box = page.createElement("checkbox");
  box.id = "smoke-done";
  form.append(name, box);
  page.body.append(form);
  try {
    check(page.getElement("input", { id: "smoke-name" }) === name, "same element");
    check(form.getElements("checkbox")[0] === box, "elements of a kind");
    check(page.getElement("input#smoke-name") === name, "same element, by selector");
    box.classList.add("smoke");
    check(page.getElements("body > form checkbox.smoke")[0] === box, "elements of a selector");
    box.setAttribute("title", "a, b");
    const both = form.getElements('checkbox[title="a, b"], input');
    check(both.length === 2 && both[0] === name && both[1] === box, "elements of two selectors");
    name.required = true;
    name.placeholder = "Your name";
    check(name.getAttribute("required") === "", "a flag");
    check(name.getAttribute("placeholder") === "Your name", "a text");
    const filter = { classNames: ["smoke"], attributes: { title: "a, b", id: true } } as const;
    check(form.getElements("checkbox", filter)[0] === box, "elements of a filter");
    const rest = form.getElements('input:not(.smoke), checkbox[title^="b"]');
    check(rest.length === 1 && rest[0] === name, "elements without a class");
    checkThrows(() => page.getElements("form + li" as "li"), TypeError, "wrong selector");
    checkThrows(() => page.getElement("li", { id: "smoke-none" }), Error, "missing element");
    checkThrows(() => page.getElement("li", { id: "smoke-name" }), Error, "wrong kind");

    const log: string[] = [];
    name.onFocus(() => log.push("focus"));
    name.onBlur(() => log.push("blur"));
    name.focus();
    name.blur();
    const init = { bubbles: true, cancelable: true };
    box.onClick(({ target }) => log.push(target === box ? "click" : "wrong target"));
    page.onChange(() => log.push(box.checked ? "checked" : "unchecked"));
    document?.getElementById("smoke-done").dispatchEvent(new PointerEvent("click", init));
    const listener = page.onKeyDown("Control+S", (event) => {
      log.push(event.key);
      event.preventDefault();
    });
    const press = (): boolean | undefined =>
      document
        ?.getElementById("smoke-name")
        .dispatchEvent(new KeyboardEvent("keydown", { ...init, key: "s", ctrlKey: true }));
    check(press() === false, "prevented");
    listener.dispose();
    check(press() === true, "disposed");
    check(log.join() === "focus,blur,click,checked,s", `events: got ${log.join()}`);
  } finally {
    form.remove();
  }
}

async function checkSwap({ document }: IBrowserGlobals): Promise<void> {
  const page = createWebPageProvider().asNative().create();
  const tasks = page.createElement("ul");
  tasks.id = "smoke-tasks";
  const search = page.createElement("input");
  search.id = "smoke-search";
  tasks.append(search);
  page.body.append(tasks);
  search.focus();
  let shown = tasks;
  try {
    const prepared = await tasks.prepareSwap((next) => {
      const other = page.createElement("input");
      other.id = "smoke-search";
      next.append(other);
    });
    check(page.getElement("ul#smoke-tasks") === tasks, "the old version, until the swap");
    check(page.getElements("input#smoke-search").length === 1, "only one element with an id");
    shown = prepared.swap();
    check(page.getElement("ul#smoke-tasks") === shown && shown !== tasks, "the new version");
    const isFocused = (): boolean =>
      document?.activeElement === document?.getElementById("smoke-search");
    // It moves after the next frame.
    for (let tries = 0; tries < 100 && !isFocused(); tries++) {
      await new Promise<void>((resolve) => void browser.setTimeout(resolve, 10));
    }
    check(isFocused(), "the focus is kept");
    checkThrows(() => prepared.swap(), Error, "swapped twice");
  } finally {
    shown.remove();
  }
}

export const done: Promise<void> = scenario({
  "the page of the browser is used, where there is one": () => {
    if (browser.document === undefined) {
      checkThrows(() => createWebPageProvider().asNative().create(), TypeError, "no page");
    } else {
      checkPage(browser);
    }
  },
  "a new version replaces a section of that page": async () => {
    if (browser.document !== undefined) await checkSwap(browser);
  },
});
