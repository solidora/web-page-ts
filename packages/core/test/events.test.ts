import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import { createWebPageProvider as createDeterministic } from "../src/deterministic.ts";
import type { InitialContent, IWebPageProvider } from "../src/index.ts";
import { BOTH_MODES } from "./both-modes.ts";
import { closeWindow } from "./jsdom.ts";

const CONTENT: readonly InitialContent[] = [
  {
    kind: "form",
    attributes: { id: "form" },
    content: [
      { kind: "input", attributes: { id: "name" } },
      { kind: "select", attributes: { id: "city" } },
      {
        kind: "button",
        attributes: { id: "save", class: "primary" },
        content: [{ kind: "b", attributes: { id: "icon" } }],
      },
    ],
  },
  { kind: "input", attributes: { id: "other" } },
  {
    kind: "details",
    attributes: { id: "more" },
    content: [
      {
        kind: "summary",
        attributes: { id: "sum" },
        content: [
          { kind: "b", attributes: { id: "bold" } },
          { kind: "a", attributes: { id: "link", href: "/" } },
        ],
      },
      { kind: "summary", attributes: { id: "second" } },
      { kind: "p", attributes: { id: "p" } },
    ],
  },
];

const openManual = () =>
  createDeterministic()
    .asManual((manual) => manual.withInitialBody(CONTENT))
    .create();

/** As a browser, which says it a bit later. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

afterAll(closeWindow);

describe.each(BOTH_MODES)("the events of a %s page", (_, open) => {
  const openPage = (): IWebPageProvider => open(CONTENT);

  it("that stay on their element are found with a selector", () => {
    const page = openPage();
    const log: string[] = [];
    page.onFocused("input, select", ({ element, target }) => {
      expect(element).toBe(target);
      log.push(`page:${element.id}`);
    });
    page.get("form#form").onFocused("input", ({ element }) => log.push(`form:${element.id}`));
    page.get("input#name").onFocused((event) => {
      event.stop();
      log.push(`itself:${event.element.id}`);
    });
    const listening = page.onUnfocused("input", ({ element }) => log.push(`-${element.id}`));
    page.get("input#name").focus();
    page.get("button#save").focus();
    page.get("input#other").focus();
    listening.dispose();
    page.get("select#city").focus();
    expect(log).toEqual([
      "page:name",
      "form:name",
      "itself:name",
      "-name",
      "page:other",
      "page:city",
    ]);
  });

  it("need a selector on the page when they stay on their element", () => {
    const page = openPage();
    for (const method of [
      "onFocused",
      "onUnfocused",
      "onPointerEnter",
      "onPointerLeave",
      "onOpenChanged",
    ]) {
      expect(() => page[method as "onFocused"]((() => {}) as never, undefined as never)).toThrow(
        new TypeError(
          `${method}() of the page takes a selector first: this event stays on its element`,
        ),
      );
    }
  });

  it("refuse a wrong selector", () => {
    const page = openPage();
    expect(() => page.onOpenChanged("li" as "details", () => {})).toThrow(
      new TypeError('onOpenChanged() only takes a selector of "details"'),
    );
    expect(() => page.onClick("lii" as "li", () => {})).toThrow(
      new TypeError('There is no kind of element "lii"'),
    );
    expect(() => page.onClick("li", undefined as never)).toThrow(TypeError);
  });

  it("tell when a details opens or closes, once each time", async () => {
    const page = openPage();
    const more = page.get("details#more");
    const [inside, itself] = [vi.fn(), vi.fn()];
    page.onOpenChanged("details#more", ({ open: isOpen }) => inside(isOpen));
    more.onOpenChanged(({ open: isOpen, element }) => itself(isOpen, element.id));
    more.open = true;
    more.open = true;
    await settle();
    more.open = false;
    await settle();
    expect(inside.mock.calls).toEqual([[true], [false]]);
    expect(itself.mock.calls).toEqual([
      [true, "more"],
      [false, "more"],
    ]);
  });

  it("don't say that a new details is open", async () => {
    const page = openPage();
    const onOpenChanged = vi.fn();
    const box = page.body.content.add("div", { id: "box" }, (div) =>
      div.with([{ kind: "details", attributes: { open: true } }]),
    );
    page.onOpenChanged("details", onOpenChanged);
    page.body.content.add([
      { kind: "details", attributes: { id: "new", open: true }, onOpenChanged },
    ]);
    box.getAll("details")[0].addSiblingAt("next", "details", { open: true });
    await settle();
    (await page.get("details#new").prepareSwap(() => {})).swap();
    await settle();
    expect(onOpenChanged).not.toHaveBeenCalled();
    page.get("details#new").open = false;
    await settle();
    expect(onOpenChanged).toHaveBeenCalledOnce();
  });
});

describe("the events of what the actor does", () => {
  it("are found by a selector, from the target up", () => {
    const page = openManual();
    const log: string[] = [];
    page.onClick("button.primary", ({ element, target }) => log.push(`${element.id} ${target.id}`));
    page.onClick("form", ({ element }) => log.push(element.id));
    const form = page.get("form#form");
    form.onClick("form", () => log.push("never: inside only"));
    form.onClick("button, b", ({ element }) => log.push(`inside ${element.id}`));
    page.onClick("details", () => log.push("never"));
    page.get("b#icon").actor.click();
    expect(log).toEqual(["inside icon", "save icon", "form"]);
  });

  it("give the value, the state or the key", () => {
    const page = openManual();
    const log: unknown[] = [];
    page.onValueChanging("input", ({ element, value }) => log.push(value, element.value));
    page.onKeyDown("input#name", "Enter", ({ element, key }) => log.push(element.id, key));
    page.onKeyDown("select", () => log.push("never"));
    page.get("form#form").onKeyDown("Enter", ({ element }) => log.push(element.id));
    page.get("input#name").actor.type("a\n");
    expect(log).toEqual(["a", "a", "form", "name", "Enter"]);
    log.length = 0;
    const age = page.body.content.add("input[type='number']", (input) =>
      input.onValueChanged(({ value }) => log.push(value)),
    );
    age.actor.type("12\n");
    expect(log).toEqual([1, 1, 12, 12, 12]);
    page.body.content.add([
      {
        kind: "checkbox",
        attributes: { id: "c" },
        onValueChanged: ({ checked }) => log.push(checked),
      },
    ]);
    page.get("checkbox#c").actor.click();
    expect(log.at(-1)).toBe(true);
  });

  it("are declared with a function for each shortcut", () => {
    const page = openManual();
    const log: string[] = [];
    page.body.content.add([
      {
        kind: "textarea",
        attributes: { id: "t" },
        onKeyDown: { "Control+Enter": () => log.push("send"), Escape: ({ key }) => log.push(key) },
      },
      { kind: "textarea", attributes: { id: "u" }, onKeyDown: ({ key }) => log.push(`all ${key}`) },
    ]);
    page.get("textarea#t").actor.press("Control+Enter");
    page.get("textarea#t").actor.press("Enter");
    page.get("textarea#t").actor.press("Escape");
    page.get("textarea#u").actor.press("Tab");
    expect(log).toEqual(["send", "Escape", "all Tab"]);
  });

  it("say what the pointer enters and leaves", () => {
    const page = openManual();
    const log: string[] = [];
    page.onPointerEnter("form, button, b, input", ({ element, button }) =>
      log.push(`+${element.id}${button ?? ""}`),
    );
    page.onPointerLeave("form, button, b, input", ({ element, buttonNumber }) =>
      log.push(`-${element.id}${buttonNumber ?? ""}`),
    );
    page.get("button#save").onPointerEnter(({ position }) => log.push(`x${position.x}`));
    page.get("b#icon").actor.pointerMove({ position: { x: 5 } });
    page.get("b#icon").actor.pointerMove();
    page.get("button#save").actor.click();
    page.get("input#other").actor.click();
    page.get("input#other").onPointerLeave(() => log.push("removed: never"));
    page.get("input#other").remove();
    page.actor.pointerMove();
    expect(log).toEqual(["+form", "+save", "x5", "+icon", "-icon", "-save", "-form", "+other"]);
  });

  it("open and close a details from its first summary", () => {
    const page = openManual();
    const more = page.get("details#more");
    const states = [
      () => page.get("summary#sum").actor.click(),
      () => page.get("b#bold").actor.click(),
      () => page.get("a#link").actor.click(),
      () => page.get("summary#second").actor.click(),
      () => page.get("p#p").actor.click(),
      () => {
        page.get("summary#sum").onClick((event) => event.skipBrowserAction());
        page.get("summary#sum").actor.click();
      },
    ].map((act) => {
      act();
      return more.open;
    });
    expect(states).toEqual([true, false, false, false, false, false]);
    page.get("summary#sum").focus();
    const onUnfocused = vi.fn();
    page.get("summary#sum").onUnfocused(onUnfocused);
    page.get("summary#sum").unfocus();
    expect(onUnfocused).toHaveBeenCalledOnce();
  });

  it("forget the focus of what moves or is removed, without an event", () => {
    const page = openManual();
    const name = page.get("input#name");
    const onUnfocused = vi.fn();
    name.onUnfocused(onUnfocused);
    name.focus();
    page.body.content.add([name]);
    name.unfocus();
    expect(onUnfocused).not.toHaveBeenCalled();
    name.focus();
    page.body.content.add("p");
    name.unfocus();
    expect(onUnfocused).toHaveBeenCalledOnce();
  });

  it("refuse a wrong shortcut", () => {
    expect(() => openManual().actor.press(1 as never)).toThrow(/^A shortcut must be a key/);
  });

  it("refuse a wrong button", () => {
    const { actor } = openManual().get("p#p");
    expect(() => actor.pointerDown({ button: "left" as "middle" })).toThrow(
      new TypeError('The button must be "primary", "middle", "secondary" or "extra", not "left"'),
    );
    for (const buttonNumber of [undefined, 3, 4.5]) {
      expect(() => actor.pointerDown({ button: "extra", buttonNumber: buttonNumber as 4 })).toThrow(
        new TypeError(
          `The buttonNumber of an "extra" button must be a whole number over 3, not ${buttonNumber}`,
        ),
      );
    }
  });
});
