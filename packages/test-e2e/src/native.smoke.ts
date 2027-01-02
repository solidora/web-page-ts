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
  const name = page.create("input", { id: "smoke-name", value: "Ada", "aria-label": "Name" });
  const box = page.create({ kind: "checkbox", attributes: { id: "smoke-done" } });
  const form = page.body.content.add("form", { style: "color: red" }, (it) => it.with([name, box]));
  try {
    check(page.get("input", { id: "smoke-name" }) === name, "same element");
    check(form.getAll("checkbox")[0] === box, "elements of a kind");
    check(page.get("input#smoke-name") === name, "same element, by selector");
    box.classes.add("smoke");
    check(page.body.getAll("body > form checkbox.smoke")[0] === box, "elements of a selector");
    box.title = "a, b";
    const both = form.getAll('checkbox[title="a, b"], input');
    check(both.length === 2 && both[0] === name && both[1] === box, "elements of two selectors");
    name.required = true;
    name.placeholder = "Your name";
    check(name.required && name.matches("input[required]"), "a flag");
    check(name.matches('input[placeholder="Your name"]'), "a text");
    check(name.aria.label === "Name" && form.style.get("color") === "red", "attributes and styles");
    form.style.set({ color: "blue !important", margin: "1px" });
    check(form.style.getAll().color === "blue !important", "an important style");
    const filter = { classes: ["smoke"], attributes: { title: "a, b", id: true } } as const;
    check(form.getAll("checkbox", filter)[0] === box, "elements of a filter");
    const rest = form.getAll('input:not(.smoke), checkbox[title^="b"]');
    check(rest.length === 1 && rest[0] === name, "elements without a class");
    checkThrows(() => page.body.getAll("form + li" as "li"), TypeError, "wrong selector");
    checkThrows(() => page.get("li", { id: "smoke-none" }), Error, "missing element");
    checkThrows(() => page.get("li", { id: "smoke-name" }), Error, "wrong kind");

    const log: string[] = [];
    name.on({ event: "focused", do: () => log.push("focus") });
    name.on({ event: "unfocused", do: () => log.push("blur") });
    name.focus();
    name.unfocus();
    const init = { bubbles: true, cancelable: true };
    box.on({
      event: "click",
      do: ({ triggeringElement }) => log.push(triggeringElement === box ? "click" : "wrong target"),
    });
    page.body.on({
      event: "valueChanged",
      where: "checkbox",
      do: ({ checked }) => log.push(checked ? "checked" : "unchecked"),
    });
    document?.getElementById("smoke-done").dispatchEvent(new PointerEvent("click", init));
    const listener = page.body.on({
      event: "keyDown",
      key: "Control+S",
      do: (event) => {
        log.push(event.key);
        event.skipBrowserAction();
      },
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
  const search = page.create("input", { id: "smoke-search" });
  const tasks = page.body.content.add("ul", { id: "smoke-tasks" }, (list) => list.with([search]));
  search.focus();
  let shown = tasks;
  try {
    const prepared = await tasks.prepareSwap((next) => {
      next.content.add("input", { id: "smoke-search" });
    });
    check(page.get("ul#smoke-tasks") === tasks, "the old version, until the swap");
    check(page.body.getAll("input#smoke-search").length === 1, "only one element with an id");
    shown = prepared.swap();
    check(page.get("ul#smoke-tasks") === shown && shown !== tasks, "the new version");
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

async function checkSizes(): Promise<void> {
  const page = createWebPageProvider().asNative().create();
  const log: string[] = [];
  const box = page.body.content.add("div", { style: "width: 20px; height: 10px" });
  const image = page.create("img", (img) =>
    img.on({ event: "loadFailed", do: ({ listenedElement }) => log.push(listenedElement.kind) }),
  );
  const listeners = [
    box.on({ event: "sizeChanged", do: ({ size }) => log.push(`${size.width}x${size.height}`) }),
    page.body.on({ event: "sizeChanged", do: () => log.push("window") }),
    page.body.on({ event: "visibilityChanged", do: () => log.push("visibility") }),
    page.on({ event: "leaving", do: ({ askToConfirm }) => askToConfirm() }),
  ];
  const until = async (wanted: string): Promise<void> => {
    for (let tries = 0; tries < 100 && !log.includes(wanted); tries++) {
      await new Promise<void>((resolve) => void browser.setTimeout(resolve, 10));
    }
  };
  try {
    image.src = "data:image/png,none";
    await until("img");
    // The size that it already has isn't told.
    await new Promise<void>((resolve) => void browser.setTimeout(resolve, 50));
    box.style.set({ width: "30px" });
    await until("30x10");
    check(log.join() === "img,30x10", `sizes and loads: got ${log.join()}`);
  } finally {
    for (const listener of listeners) listener.dispose();
    box.remove();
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
  "that page tells sizes and what fails to load": async () => {
    if (browser.document !== undefined) await checkSizes();
  },
});
