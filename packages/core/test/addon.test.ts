import { afterEach, describe, expect, expectTypeOf, it, vi } from "vite-plus/test";
import {
  createWebPageProvider as createDeterministic,
  type IManualAddonHost,
  type IManualWebPageProvider,
} from "../src/deterministic.ts";
import {
  createWebPageProvider,
  type IAddon,
  type INativeAddonHost,
  type IWebPageProvider,
} from "../src/index.ts";
import { closeWindow, openWindow } from "./jsdom.ts";

/** Counts the elements of a page, in any mode. */
const counting = (name = "counting"): IAddon<{ readonly counter: { count(): number } }> => ({
  name,
  attach: ({ page }) => ({ counter: { count: () => page.body.getAll("p").length } }),
});

const nativeOnly: IAddon<{ readonly native: unknown }, INativeAddonHost> = {
  name: "native only",
  attach: ({ mode, document }) => ({ native: [mode, document] }),
};

const manualOnly: IAddon<{ readonly press: () => void }, IManualAddonHost> = {
  name: "manual only",
  attach: ({ page }) => ({ press: () => page.actor.perform({ action: "press", with: "Enter" }) }),
};

afterEach(closeWindow);

describe("an addon", () => {
  it("adds to a native page, whose content is there", () => {
    openWindow("");
    const page = createWebPageProvider()
      .use(counting())
      .asNative((native) => native.withInitialBody([{ kind: "p" }]))
      .create();
    expectTypeOf(page.counter.count()).toEqualTypeOf<number>();
    expect(page.counter.count()).toBe(1);
  });

  it("adds to a manual page, whose content is there", () => {
    const page = createDeterministic()
      .use(counting())
      .asManual((manual) => manual.withInitialBody([{ kind: "p" }, { kind: "p" }]))
      .create();
    expect(page.counter.count()).toBe(2);
    expect(Object.keys(page)).toContain("counter");
  });

  it("gets the browser's document in native mode", () => {
    const { document } = openWindow("");
    const page = createWebPageProvider().use(nativeOnly).asNative().create();
    expect(page.native).toEqual(["native", document]);
  });

  it("finds the body in the document in memory", () => {
    const names: (readonly string[])[] = [];
    createDeterministic()
      .use({
        name: "names",
        attach: ({ document }) => {
          for (const name of ["*", "body", "p"]) {
            const found = Array.from(document.getElementsByTagName(name));
            names.push(found.map(({ localName }) => localName));
          }
          return {};
        },
      })
      .asManual((manual) => manual.withInitialBody([{ kind: "p" }]))
      .create();
    expect(names).toEqual([["body", "p"], ["body"], ["p"]]);
  });

  it("gets the document in memory and the actor in manual mode", () => {
    const attach = vi.fn<(host: IManualAddonHost) => object>(() => ({}));
    const page = createDeterministic()
      .use(manualOnly)
      .use({ name: "document", attach })
      .asManual((manual) => manual.withInitialBody([{ kind: "p", attributes: { id: "one" } }]))
      .create();
    const pressed = vi.fn();
    page.body.on({ event: "keyDown", key: "Enter", do: pressed });
    page.press();
    expect(pressed).toHaveBeenCalledOnce();
    const [host] = attach.mock.calls[0];
    expect(host).toMatchObject({ mode: "manual", page });
    expect(host.document.getElementById("one")?.localName).toBe("p");
  });

  it("knows which elements wait to be shown", async () => {
    openWindow("<p id=one></p>");
    const attach = vi.fn<(host: INativeAddonHost) => object>(() => ({}));
    const page = createWebPageProvider().use({ name: "waiting", attach }).asNative().create();
    const [{ document, isWaiting }] = attach.mock.calls[0];
    const prepared = await page.get("p#one").prepareSwap(() => {});
    expect(Array.from(document.getElementsByTagName("p"), isWaiting)).toEqual([false, true]);
    prepared.dispose();
  });

  it("knows which element has the focus", () => {
    const attach = vi.fn<(host: IManualAddonHost) => object>(() => ({}));
    const page = createDeterministic()
      .use({ name: "focus", attach })
      .asManual((manual) => manual.withInitialBody([{ kind: "input", attributes: { id: "one" } }]))
      .create();
    const [{ document }] = attach.mock.calls[0];
    expect(document.activeElement).toBe(document.body);
    page.get("input#one").focus();
    expect(document.activeElement).toBe(document.getElementById("one"));
  });

  it("reads the styles of an element in memory", () => {
    const attach = vi.fn<(host: IManualAddonHost) => object>(() => ({}));
    createDeterministic().use({ name: "styles", attach }).asManual().create();
    const { style } = attach.mock.calls[0][0].document.createElement("p");
    style.cssText = "color: red !important; left: 1px";
    expect(["color", "left", "top"].map((name) => style.getPropertyValue(name))).toEqual([
      "red",
      "1px",
      "",
    ]);
  });

  it("is attached once for each page", () => {
    const attach = vi.fn(() => ({ own: {} }));
    const builder = createDeterministic().use({ name: "own", attach }).asManual();
    expect(attach).not.toHaveBeenCalled();
    expect(builder.create().own).not.toBe(builder.create().own);
    expect(attach).toHaveBeenCalledTimes(2);
  });

  it("sees what those before it added", () => {
    const page = createDeterministic()
      .use(counting())
      .use({ name: "seeing", attach: (host) => ({ seen: "counter" in host.page }) })
      .asManual()
      .create();
    expect(page.seen).toBe(true);
  });

  it("adds what the code can't replace", () => {
    const page = createDeterministic().use(counting()).asManual().create();
    expect(() => Object.assign(page, { counter: 1 })).toThrow(TypeError);
  });
});

describe("use()", () => {
  it("gives a new builder", () => {
    const builder = createDeterministic();
    builder.use(counting());
    expect("counter" in builder.asManual().create()).toBe(false);
  });

  it.each([
    ["native", createWebPageProvider],
    ["manual", createDeterministic],
  ])("takes neither the function that makes an addon, nor the same one twice (%s)", (_, create) => {
    const builder = create() as ReturnType<typeof createDeterministic>;
    expect(() => builder.use(counting as never)).toThrow(
      new TypeError("use() takes an addon: call the function that makes it, e.g. use(addon())"),
    );
    expect(() => builder.use(counting()).use(counting())).toThrow(
      new Error('The addon "counting" is already used'),
    );
  });

  it.each(["get", "actor", "on", "body"])("doesn't let an addon replace %s", (member) => {
    const builder = createDeterministic()
      .use({ name: "clash", attach: () => ({ [member]: 1 }) })
      .asManual();
    expect(() => builder.create()).toThrow(
      new Error(`The addon "clash" adds "${member}", which the page already has`),
    );
  });

  it("doesn't take an addon of the other mode", () => {
    // @ts-expect-error: it needs the actor
    createWebPageProvider().use(manualOnly);
    // @ts-expect-error: it needs the browser
    createDeterministic().use(nativeOnly);
  });

  it("changes no type without an addon", () => {
    const manual = createDeterministic().asManual();
    const native = createWebPageProvider().asNative();
    expectTypeOf<ReturnType<typeof manual.create>>().toEqualTypeOf<IManualWebPageProvider>();
    expectTypeOf<ReturnType<typeof native.create>>().toEqualTypeOf<IWebPageProvider>();
  });
});
