import type { IManualWebPageProvider } from "@solidora/web-page/deterministic";
import { createWebPageProvider as createNative } from "@solidora/web-page";
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { describe, expect, it, vi } from "vite-plus/test";
// @ts-expect-error: @types/jsdom isn't there.
import { JSDOM } from "jsdom";
import { addon as nativeAddon } from "../src/index.ts";
import defaultAddon, { addon, type WithCompatApi } from "../src/deterministic.ts";
import { BODY } from "./scenarios.ts";

const openPage = (): IManualWebPageProvider & WithCompatApi =>
  createWebPageProvider()
    .use(addon())
    .asManual((manual) => manual.withInitialBody(BODY))
    .create();

const README = "isn't available yet: see the README of @solidora/web-page-addon-compat";

describe("what tests don't have yet", () => {
  const { document } = openPage().compat;
  const title = document.getElementById("title")!;
  const link = document.getElementById("link") as HTMLAnchorElement;

  it.each<[what: string, act: () => unknown]>([
    ['"scrollWidth" of <h1>', () => title.scrollWidth],
    ['Setting "innerHTML" of <h1>', () => (title.innerHTML = "<b></b>")],
    ['"title" of the document', () => document.title],
    ['Setting "title" of the document', () => (document.title = "x")],
    ['"entries" of a DOMTokenList', () => title.classList.entries()],
    ['"length" of a style', () => title.style.length],
    ['"length" of a style', () => Object.assign(title.style, { length: 1 })],
    ['"namedItem" of an HTMLCollection', () => title.children.namedItem("a")],
    ["cloneNode(true)", () => title.cloneNode(true)],
    ["What contains the <body>, the <html> element,", () => document.body.parentElement],
    ["What contains the <body>, the <html> element,", () => document.body.parentNode],
    [
      'Listening to "click" with "capture"',
      () => title.addEventListener("click", () => {}, { capture: true }),
    ],
    ['The selector "li:hover"', () => document.querySelector("li:hover")],
    ['The selector "li:nth-child(2)"', () => title.matches("li:nth-child(2)")],
    ['The selector "li >"', () => document.querySelectorAll("li >")],
    ['The selector "> li"', () => document.querySelectorAll("> li")],
    ['The selector "li,,b"', () => title.closest("li,,b")],
    ['The selector ""', () => document.querySelector("")],
    ['The selector "#1"', () => document.querySelector("#1")],
    ['The selector ":checked" on an <option>', () => document.querySelector("option:checked")],
  ])("throws for %s", (what, act) => {
    expect(act).toThrow(new Error(`${what} ${README}`));
  });

  it("throws for the full address of a relative link", () => {
    link.href = "/help";
    expect(link.getAttribute("href")).toBe("/help");
    expect(() => link.href).toThrow(
      `"href" of a relative address, unlike getAttribute("href"), ${README}`,
    );
    link.removeAttribute("href");
    expect(link.href).toBe("");
  });

  it("throws for what an event doesn't have", () => {
    const page = openPage();
    const listener = vi.fn<(event: Event) => void>();
    page.compat.document.addEventListener("click", listener);
    page.get("button#save").actor.perform({ action: "click" });
    expect(() => listener.mock.calls[0][0].timeStamp).toThrow(
      `"timeStamp" of a "click" event ${README}`,
    );
  });

  it("throws for an element of another page", () => {
    const other = openPage().compat.document.createElement("p");
    expect(() => title.append(other)).toThrow(
      new TypeError(
        "In tests, this takes an element or a text of page.compat.document, and nothing else",
      ),
    );
  });
});

describe("the document of a manual page", () => {
  it("is the one of the main API", () => {
    const page = openPage();
    const { document } = page.compat;
    const name = document.querySelector<HTMLInputElement>("#name")!;
    name.value = "Bob";
    expect(page.get("input#name").value).toBe("Bob");
    page.get("h1#title").content.text = "Done";
    expect(document.querySelector("h1")?.textContent).toBe("Done");
    page.get("ul#tasks").content.add("li", { id: "new" });
    expect(document.getElementById("tasks")!.lastElementChild!.id).toBe("new");
  });

  it("gets the pointer and the keys of the actor, in the order of the listeners", () => {
    const page = openPage();
    const log: unknown[] = [];
    const save = page.compat.document.getElementById("save")!;
    page.get("button#save").on({
      event: "pointerDown",
      do: ({ skipBrowserAction }) => {
        log.push("main");
        skipBrowserAction();
      },
    });
    save.addEventListener("pointerdown", (event) => {
      log.push([event.clientX, event.button, event.shiftKey, event.defaultPrevented]);
    });
    page.get("button#save").actor.perform({
      action: "pointerDown",
      with: { position: { x: 3 }, button: "secondary", modifiers: { shift: true } },
    });
    expect(log).toEqual(["main", [3, 2, true, true]]);
  });

  it("lets an error of a listener go up to the test", () => {
    const page = openPage();
    page.compat.document.addEventListener("click", () => {
      throw new Error("Oops");
    });
    expect(() => page.get("button#save").actor.perform({ action: "click" })).toThrow("Oops");
  });

  it("can be awaited, compared and written by a test runner", async () => {
    const title = openPage().compat.document.getElementById("title")!;
    expect(await Promise.resolve(title)).toBe(title);
    expect(title).not.toEqual(null);
    expect(() => expect(title).toBe(1)).toThrow(/to be 1/);
    expect(title.autofocus).toBe(false);
  });

  it("writes the styles of one browser with their dash", () => {
    const title = openPage().compat.document.getElementById("title")!;
    Object.assign(title.style, { webkitUserSelect: "none", MozAppearance: "none" });
    expect(title.getAttribute("style")).toBe("-webkit-user-select: none; -moz-appearance: none;");
  });

  it("has properties that can only be read", () => {
    const { document } = openPage().compat;
    const list = document.querySelector("select")!;
    list.setAttribute("multiple", "");
    expect(() => Object.assign(list, { type: "x" })).not.toThrow();
    expect(list.type).toBe("select-multiple");
  });
});

describe("the document of a native page", () => {
  const { window } = new JSDOM(
    '<!doctype html><body><p id="one">One</p><svg id="icon"></svg></body>',
  ) as { window: Window & typeof globalThis };
  const { document: ofBrowser } = window;
  Object.assign(globalThis, { document: ofBrowser });
  const page = createNative().use(nativeAddon()).asNative().create();
  const { document } = page.compat;

  it("gives the browser's own elements", () => {
    const one = document.getElementById("one");
    expect(one).toBe(ofBrowser.getElementById("one"));
    expect(one).toBeInstanceOf(window.HTMLElement);
    expect(document.createElement("p")).toBeInstanceOf(window.HTMLParagraphElement);
    expect(document.querySelector("#icon")).toBeInstanceOf(window.SVGElement);
    expect(document.querySelectorAll("p")[0]).toBe(one);
    expect(document.body).toBe(ofBrowser.body);
    expect(document.activeElement).toBe(ofBrowser.body);
  });

  it("gives the browser's own events", () => {
    const listener = vi.fn<(this: unknown, event: Event) => void>();
    document.addEventListener("click", listener, { once: true });
    const event = new window.MouseEvent("click", { bubbles: true });
    ofBrowser.body.dispatchEvent(event);
    ofBrowser.body.dispatchEvent(event);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0][0]).toBe(event);
    expect(listener.mock.contexts[0]).toBe(ofBrowser);
  });

  it("is on core, and says what is missing as in tests", () => {
    expect(document).not.toBe(ofBrowser);
    expect(() => document.title).toThrow(`"title" of the document ${README}`);
    expect(() => document.querySelector("p:hover")).toThrow(`The selector "p:hover" ${README}`);
  });

  it("doesn't find a version that isn't shown yet, as core doesn't", async () => {
    const prepared = await page.get("p#one").prepareSwap(() => {});
    expect(ofBrowser.querySelectorAll("p")).toHaveLength(2);
    expect(document.querySelectorAll("p")).toHaveLength(1);
    expect(document.getElementsByTagName("p")).toHaveLength(1);
    prepared.dispose();
  });

  it("has no body before the browser has read it", () => {
    const { body } = ofBrowser;
    body.remove();
    expect(document.body).toBeNull();
    ofBrowser.documentElement.append(body);
  });
});

it("is for the tests only, as the other one is for the browser", () => {
  // @ts-expect-error: it has the document of a browser
  createWebPageProvider().use(nativeAddon());
  // @ts-expect-error: it has a document in memory
  createNative().use(addon());
});

it("is the default export too", () => {
  expect(defaultAddon).toBe(addon);
});
