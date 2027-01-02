import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createWebPageProvider as createDeterministic,
  type IManualWebPageProvider,
  type InitialContent,
} from "../src/deterministic.ts";
import { createWebPageProvider, type IWebPageProvider } from "../src/index.ts";
import { closeWindow, type ITestWindow, openWindow } from "./jsdom.ts";

const CONTENT: readonly InitialContent[] = [
  { kind: "p", attributes: { id: "text" }, content: ["Buy ", { kind: "b", content: ["bread"] }] },
  { kind: "input", attributes: { id: "name", value: "Ada" } },
  { kind: "input[type='number']", attributes: { id: "age", value: 3 } },
  { kind: "button", attributes: { id: "save" } },
  { kind: "a", attributes: { id: "help", href: "/help" } },
  { kind: "img", attributes: { id: "logo", src: "/logo.png" } },
  { kind: "video", attributes: { id: "film" } },
];

const openManual = (): IManualWebPageProvider =>
  createDeterministic()
    .asManual((manual) => manual.withInitialBody(CONTENT))
    .create();

const openNative = (): { readonly page: IWebPageProvider; readonly window: ITestWindow } => {
  const window = openWindow("");
  const page = createWebPageProvider()
    .asNative((native) => native.withInitialBody(CONTENT))
    .create();
  return { page, window };
};

afterEach(closeWindow);

describe("the events of a manual page", () => {
  it("say when the pointer comes over the page and leaves it", () => {
    const page = openManual();
    const log: string[] = [];
    page.body.on({
      event: "pointerEnter",
      do: ({ listenedElement, triggeringElement }) =>
        log.push(`+${listenedElement.kind} ${triggeringElement.kind}`),
    });
    page.body.on({ event: "pointerLeave", do: ({ position }) => log.push(`-${position.x}`) });
    page.get("button#save").on({ event: "pointerLeave", do: () => log.push("-save") });
    page.get("button#save").actor.perform({ action: "pointerMove" });
    page.actor.perform({ action: "pointerLeave", with: { position: { x: 9 } } });
    page.actor.perform({ action: "pointerLeave" });
    page.actor.perform({ action: "pointerMove" });
    page.get("button#save").actor.perform({ action: "pointerMove" });
    expect(log).toEqual(["-save", "-9", "+body body"]);
  });

  it("say the new size of the page", () => {
    const page = openManual();
    const sizes: unknown[] = [];
    const listener = page.body.on({
      event: "sizeChanged",
      do: (event) => sizes.push(event),
    });
    page.actor.perform({ action: "resize", with: { width: 1024, height: 768 } });
    page.actor.perform({ action: "resize", with: { width: 400, height: 768 } });
    page.actor.perform({ action: "resize", with: { width: 400, height: 768 } });
    page.actor.perform({ action: "resize", with: { width: 400, height: 700 } });
    listener.dispose();
    page.actor.perform({ action: "resize", with: { width: 1, height: 1 } });
    expect(sizes).toEqual([
      { listenedElement: page.body, size: { width: 400, height: 768 } },
      { listenedElement: page.body, size: { width: 400, height: 700 } },
    ]);
  });

  it("say the new size of an element", () => {
    const page = openManual();
    const text = page.get("p#text");
    const sizes: unknown[] = [];
    const listener = text.on({ event: "sizeChanged", do: (event) => sizes.push(event) });
    text.on({ event: "sizeChanged", do: ({ size }) => sizes.push(size.height) });
    page.get("button#save").actor.perform({ action: "resize", with: { width: 1, height: 1 } });
    text.actor.perform({ action: "resize", with: { width: 10, height: 20 } });
    text.actor.perform({ action: "resize", with: { width: 10, height: 20 } });
    listener.dispose();
    text.actor.perform({ action: "resize", with: { width: 10, height: 30 } });
    expect(sizes).toEqual([{ listenedElement: text, size: { width: 10, height: 20 } }, 20, 30]);
  });

  it.each([-1, Number.NaN, "1"])("refuse the side %j", (side) => {
    const { actor, body } = openManual();
    const error = new TypeError(
      `The width and the height must be numbers of pixels, not ${typeof side === "string" ? '"1"' : side}`,
    );
    expect(() =>
      actor.perform({ action: "resize", with: { width: side as 1, height: 1 } }),
    ).toThrow(error);
    expect(() =>
      body.actor.perform({ action: "resize", with: { width: 1, height: side as 1 } }),
    ).toThrow(error);
    expect(() => actor.perform({ action: "resize", with: null as never })).toThrow(
      new TypeError("The size must be an object, not null"),
    );
  });

  it("say when the page is hidden and shown", () => {
    const page = openManual();
    const log: unknown[] = [];
    page.body.on({
      event: "visibilityChanged",
      do: ({ listenedElement, visible }) => log.push(listenedElement.kind, visible),
    });
    page.actor.perform({ action: "show" });
    page.actor.perform({ action: "hide" });
    page.actor.perform({ action: "hide" });
    page.actor.perform({ action: "show" });
    expect(log).toEqual(["body", false, "body", true]);
  });

  it("say what is selected", () => {
    const page = openManual();
    const log: string[] = [];
    page.body.on({
      event: "selectionChanged",
      do: ({ listenedElement, triggeringElement, text }) =>
        log.push(`${listenedElement.kind} ${triggeringElement.kind} ${text}`),
    });
    const [text, name] = [page.get("p#text"), page.get("input#name")];
    text.actor.perform({ action: "selectText" });
    text.actor.perform({ action: "selectText" });
    text.actor.perform({ action: "selectText", with: "y br" });
    name.actor.perform({ action: "selectText", with: "da" });
    name.actor.perform({ action: "type", with: "m" });
    name.actor.perform({ action: "type", with: "s" });
    name.actor.perform({ action: "selectText" });
    page.get("button#save").actor.perform({ action: "click" });
    page.get("a#help").actor.perform({ action: "click" });
    text.actor.perform({ action: "click" });
    text.actor.perform({ action: "click" });
    page.get("button#save").actor.perform({ action: "selectText" });
    expect(log).toEqual([
      "body p Buy bread",
      "body p y br",
      "body input da",
      "body body ",
      "body input Adams",
      "body body ",
    ]);
    expect(() => text.actor.perform({ action: "selectText", with: "milk" })).toThrow(
      new Error(`This p hasn't the text "milk"`),
    );
    expect(() => text.actor.perform({ action: "selectText", with: 1 as never })).toThrow(
      new TypeError("The text must be a string, not 1"),
    );
  });

  it("keep the selection when the code skips what the pointer does", () => {
    const page = openManual();
    const onSelection = vi.fn();
    page.get("p#text").actor.perform({ action: "selectText" });
    page.body.on({ event: "selectionChanged", do: onSelection });
    const text = page.get("p#text");
    text.on({ event: "pointerDown", do: ({ skipBrowserAction }) => skipBrowserAction() });
    text.actor.perform({ action: "click" });
    expect(onSelection).not.toHaveBeenCalled();
  });

  it("say what is loaded, or isn't", () => {
    const page = openManual();
    const log: string[] = [];
    const [logo, film] = [page.get("img#logo"), page.get("video#film")];
    logo.on({
      event: "loaded",
      do: ({ listenedElement }) => log.push(`itself ${listenedElement.src}`),
    });
    page.body.on({
      event: "loaded",
      where: "img",
      do: ({ listenedElement }) => log.push(listenedElement.id),
    });
    page.body.on({
      event: "loadFailed",
      where: "img, video",
      do: ({ triggeringElement }) => log.push(`no ${triggeringElement.id}`),
    });
    logo.actor.perform({ action: "load" });
    logo.actor.perform({ action: "failToLoad" });
    film.actor.perform({ action: "failToLoad" });
    expect(() => film.actor.perform({ action: "load" as "click" })).toThrow(/^On this video, /);
    expect(() => page.get("p#text").actor.perform({ action: "failToLoad" as "click" })).toThrow(
      /^On this p, /,
    );
    expect(log).toEqual(["logo", "itself /logo.png", "no logo", "no film"]);
  });

  it("say that the user leaves, and whether the code asks to confirm", () => {
    const page = openManual();
    let isSaved = true;
    const listener = page.on({
      event: "leaving",
      do: ({ askToConfirm }) => {
        if (!isSaved) askToConfirm();
      },
    });
    expect(page.actor.perform({ action: "leave" })).toEqual({ isConfirmationAsked: false });
    isSaved = false;
    expect(page.actor.perform({ action: "leave" })).toEqual({ isConfirmationAsked: true });
    listener.dispose();
    expect(page.actor.perform({ action: "leave" })).toEqual({ isConfirmationAsked: false });
  });

  it("can't be about an element that isn't on the page", () => {
    const page = openManual();
    const logo = page.get("img#logo");
    logo.remove();
    const error = new Error("This img is not on the page: the actor can't see it");
    expect(() => logo.actor.perform({ action: "load" })).toThrow(error);
    expect(() => logo.actor.perform({ action: "failToLoad" })).toThrow(error);
    expect(() => logo.actor.perform({ action: "selectText" })).toThrow(error);
    expect(() => logo.actor.perform({ action: "resize", with: { width: 1, height: 1 } })).toThrow(
      error,
    );
  });

  it("filter the key that goes up, whatever else is held", () => {
    const page = openManual();
    const keys: string[] = [];
    page.body.on({ event: "keyUp", key: "S", do: ({ key }) => keys.push(key) });
    page.actor.perform({ action: "press", with: "Control+Shift+S" });
    page.actor.perform({ action: "press", with: "S" });
    page.actor.perform({ action: "press", with: "A" });
    expect(keys).toEqual(["S", "s"]);
  });
});

describe("the events of a native page", () => {
  it("are also those of what is around the body", () => {
    const { page, window } = openNative();
    const html = window.document.documentElement;
    const log: string[] = [];
    for (const event of ["click", "pointerEnter", "pointerLeave"] as const) {
      page.body.on({
        event,
        do: (one: { readonly listenedElement: unknown; readonly triggeringElement: unknown }) => {
          expect([one.listenedElement, one.triggeringElement]).toEqual([page.body, page.body]);
          log.push(event);
        },
      });
    }
    page.body.on({ event: "click", where: "body, button" as "button", do: () => log.push("no") });
    html.dispatchEvent(new window.PointerEvent("click", { bubbles: true }));
    for (const type of ["pointerenter", "pointerleave"]) {
      html.dispatchEvent(new window.PointerEvent(type));
      window.document.getElementById("save").dispatchEvent(new window.PointerEvent(type));
    }
    expect(log).toEqual(["click", "pointerEnter", "pointerLeave"]);
  });

  it("say the new size of the window", () => {
    const { page, window } = openNative();
    const sizes: unknown[] = [];
    page.body.on({ event: "sizeChanged", do: ({ size }) => sizes.push(size) });
    Object.assign(window, { innerWidth: 400, innerHeight: 300 });
    window.dispatchEvent(new window.Event("resize"));
    expect(sizes).toEqual([{ width: 400, height: 300 }]);
  });

  it("say the new size of an element, but not the one that it has", () => {
    const { page, window } = openNative();
    let tell: (width: number, height: number) => void = () => {};
    const disconnect = vi.fn();
    const observe = vi.fn();
    Object.assign(window, {
      ResizeObserver: class {
        readonly observe = observe;
        readonly disconnect = disconnect;
        constructor(callback: (entries: readonly object[]) => void) {
          tell = (inlineSize, blockSize) =>
            callback([{ borderBoxSize: [{ inlineSize, blockSize }] }]);
        }
      },
    });
    const sizes: unknown[] = [];
    const size = { width: 100, height: 20 };
    const save = page.get("button#save");
    for (const [name, value] of [
      ["offsetWidth", size.width],
      ["offsetHeight", size.height],
    ] as const) {
      Object.defineProperty(window.document.getElementById("save"), name, { value });
    }
    const listener = save.on({ event: "sizeChanged", do: (event) => sizes.push(event) });
    tell(100.4, 19.6);
    tell(50, 20);
    tell(100.4, 19.6);
    save.style.set({ "writing-mode": "vertical-rl" });
    tell(10, 30);
    expect(sizes).toEqual([
      { listenedElement: save, size: { width: 50, height: 20 } },
      { listenedElement: save, size: { width: 100.4, height: 19.6 } },
      { listenedElement: save, size: { width: 30, height: 10 } },
    ]);
    listener.dispose();
    expect(disconnect).toHaveBeenCalledOnce();
    save.on({ event: "sizeChanged", do: ({ size: { width } }) => sizes.push(width) });
    tell(100, 30);
    expect(sizes.at(-1)).toBe(30);
  });

  it("say when the page is hidden and shown", () => {
    const { page, window } = openNative();
    const log: boolean[] = [];
    page.body.on({ event: "visibilityChanged", do: ({ visible }) => log.push(visible) });
    for (const value of ["hidden", "visible"]) {
      Object.defineProperty(window.document, "visibilityState", { value, configurable: true });
      window.document.dispatchEvent(new window.Event("visibilitychange"));
    }
    expect(log).toEqual([false, true]);
  });

  it("say what is selected, on the page or in a field", () => {
    const { page, window } = openNative();
    const { document } = window;
    const log: string[] = [];
    const say = (): unknown => document.dispatchEvent(new window.Event("selectionchange"));
    page.body.on({
      event: "selectionChanged",
      do: ({ triggeringElement, text }) =>
        log.push(`${triggeringElement.id || triggeringElement.kind} ${text}`),
    });
    say();
    const selection = document.getSelection();
    selection.selectAllChildren(document.getElementById("text"));
    say();
    say();
    page.get("input#age[type='number']").focus();
    say();
    selection.selectAllChildren(document.getElementById("text").lastChild);
    say();
    page.get("input#name").focus();
    (document.getElementById("name") as unknown as { select(): void }).select();
    say();
    page.get("input#name").unfocus();
    selection.removeAllRanges();
    say();
    expect(log).toEqual(["text Buy bread", "body ", "b bread", "name Ada", "body "]);
  });

  it("say what a browser selects in a text, or that nothing can be", () => {
    const { page, window } = openNative();
    const { document } = window;
    const log: string[] = [];
    page.body.on({
      event: "selectionChanged",
      do: ({ triggeringElement, text }) => log.push(`${triggeringElement.kind} ${text}`),
    });
    const say = (): unknown => document.dispatchEvent(new window.Event("selectionchange"));
    const bold = document.getElementById("text").lastChild;
    document.getSelection().selectAllChildren(bold.lastChild);
    vi.spyOn(document.getSelection(), "toString").mockReturnValue("bread");
    say();
    // A frame that isn't shown has no selection, and a page may have no active element.
    vi.spyOn(document, "getSelection").mockReturnValue(null as never);
    Object.defineProperty(document, "activeElement", { value: null });
    say();
    expect(log).toEqual(["b bread", "body "]);
  });

  it("say what is loaded, or isn't", () => {
    const { page, window } = openNative();
    const log: string[] = [];
    page
      .get("img#logo")
      .on({ event: "loaded", do: ({ listenedElement }) => log.push(listenedElement.id) });
    page.body.on({
      event: "loaded",
      where: "img",
      do: ({ listenedElement }) => log.push(listenedElement.kind),
    });
    page.body.on({ event: "loadFailed", where: "img", do: () => log.push("no") });
    for (const type of ["load", "error"]) {
      window.document.getElementById("logo").dispatchEvent(new window.Event(type));
    }
    expect(log).toEqual(["img", "logo", "no"]);
  });

  it("say that the user leaves", () => {
    const { page, window } = openNative();
    const leave = (): boolean =>
      window.dispatchEvent(new window.Event("beforeunload", { cancelable: true }));
    const listener = page.on({ event: "leaving", do: ({ askToConfirm }) => askToConfirm() });
    expect(leave()).toBe(false);
    listener.dispose();
    expect(leave()).toBe(true);
  });
});
