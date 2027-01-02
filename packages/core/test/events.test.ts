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
    page.body.on({
      event: "focused",
      where: "input, select",
      do: ({ listenedElement, triggeringElement }) => {
        expect(listenedElement).toBe(triggeringElement);
        log.push(`body:${listenedElement.id}`);
      },
    });
    page.get("form#form").on({
      event: "focused",
      where: "input",
      do: ({ listenedElement }) => log.push(`form:${listenedElement.id}`),
    });
    page.get("input#name").on({
      event: "focused",
      do: ({ listenedElement }) => log.push(`itself:${listenedElement.id}`),
    });
    const listening = page.body.on({
      event: "unfocused",
      where: "input",
      do: ({ listenedElement }) => log.push(`-${listenedElement.id}`),
    });
    page.get("input#name").focus();
    page.get("button#save").focus();
    page.get("input#other").focus();
    listening.dispose();
    page.get("select#city").focus();
    expect(log).toEqual([
      "body:name",
      "form:name",
      "itself:name",
      "-name",
      "body:other",
      "body:city",
    ]);
  });

  it("are only the leaving ones on the page itself", () => {
    const page = openPage();
    const error = new TypeError(
      'The page itself only has the event "leaving", without where or key: for the others, use on() of an element or of page.body',
    );
    const handler = (): void => {};
    expect(() => page.on({ event: "click" as "leaving", do: handler })).toThrow(error);
    expect(() => page.on({ event: "leaving", where: "li", do: handler } as never)).toThrow(error);
    expect(() => page.on({ event: "leaving", key: "S", do: handler } as never)).toThrow(error);
    expect(() => page.on({ event: "leaving", do: 1 as never })).toThrow(
      new TypeError("do must be a function, not 1"),
    );
  });

  it.each<[string, object]>([
    ['There is no event "onClick"', { event: "onClick" }],
    ["There is no event undefined", {}],
    ["There is no event 1", { event: 1 }],
    ['There is no event "toString"', { event: "toString" }],
    ['on() takes event, where, key and do, but no "when"', { event: "click", when: "li" }],
    ['The event "click" takes no key', { event: "click", key: "S" }],
    ['The event "sizeChanged" takes no where', { event: "sizeChanged", where: "li" }],
    ['The kind "body" has no event "openChanged"', { event: "openChanged" }],
    ['The kind "li" has no event "loaded"', { event: "loaded", where: "img, li" }],
    [
      'A key must be one alone, e.g. "S" or "Enter", not "Control+S"',
      { event: "keyUp", key: "Control+S" },
    ],
    ['A key must be one alone, e.g. "S" or "Enter", not "s"', { event: "keyUp", key: "s" }],
    ['A key must be one alone, e.g. "S" or "Enter", not 1', { event: "keyUp", key: 1 }],
  ])("refuse what is wrong: %s", (message, listening) => {
    const page = openPage();
    expect(() => page.body.on({ do: () => {}, ...listening } as never)).toThrow(
      new TypeError(message),
    );
  });

  it("of the body are only for the body", () => {
    const save = openPage().get("button#save");
    for (const event of ["visibilityChanged", "selectionChanged"]) {
      expect(() => save.on({ event, do: () => {} } as never)).toThrow(
        new TypeError(`The kind "button" has no event "${event}"`),
      );
    }
  });

  it("refuse a wrong selector", () => {
    const page = openPage();
    expect(() =>
      page.body.on({ event: "openChanged", where: "li" as "details", do: () => {} }),
    ).toThrow(new TypeError('The kind "li" has no event "openChanged"'));
    expect(() => page.body.on({ event: "click", where: "lii" as "li", do: () => {} })).toThrow(
      new TypeError('There is no kind of element "lii"'),
    );
    expect(() => page.body.on({ event: "click", where: "li", do: undefined as never })).toThrow(
      TypeError,
    );
  });

  it("tell when a details opens or closes, once each time", async () => {
    const page = openPage();
    const more = page.get("details#more");
    const [inside, itself] = [vi.fn(), vi.fn()];
    page.body.on({
      event: "openChanged",
      where: "details#more",
      do: ({ open: isOpen }) => inside(isOpen),
    });
    more.on({
      event: "openChanged",
      do: ({ open: isOpen, listenedElement }) => itself(isOpen, listenedElement.id),
    });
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
    page.body.on({ event: "openChanged", where: "details", do: onOpenChanged });
    page.body.content.add([
      {
        kind: "details",
        attributes: { id: "new", open: true },
        on: [{ event: "openChanged", do: onOpenChanged }],
      },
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
    page.body.on({
      event: "click",
      where: "button.primary",
      do: ({ listenedElement, triggeringElement }) =>
        log.push(`${listenedElement.id} ${triggeringElement.id}`),
    });
    page.body.on({
      event: "click",
      where: "form",
      do: ({ listenedElement }) => log.push(listenedElement.id),
    });
    const form = page.get("form#form");
    form.on({ event: "click", where: "form", do: () => log.push("never: inside only") });
    form.on({
      event: "click",
      where: "button, b",
      do: ({ listenedElement }) => log.push(`inside ${listenedElement.id}`),
    });
    page.body.on({ event: "click", where: "details", do: () => log.push("never") });
    page.get("b#icon").actor.perform({ action: "click" });
    expect(log).toEqual(["inside icon", "save icon", "form"]);
  });

  it("give the value, the state or the key", () => {
    const page = openManual();
    const log: unknown[] = [];
    page.body.on({
      event: "valueChanging",
      where: "input",
      do: ({ listenedElement, value }) => log.push(value, listenedElement.value),
    });
    page.body.on({
      event: "keyDown",
      where: "input#name",
      key: "Enter",
      do: ({ listenedElement, key }) => log.push(listenedElement.id, key),
    });
    page.body.on({ event: "keyDown", where: "select", do: () => log.push("never") });
    page.get("form#form").on({
      event: "keyDown",
      key: "Enter",
      do: ({ listenedElement }) => log.push(listenedElement.id),
    });
    page.get("input#name").actor.perform({ action: "type", with: "a\n" });
    expect(log).toEqual(["a", "a", "form", "name", "Enter"]);
    log.length = 0;
    const age = page.body.content.add("input[type='number']", (input) =>
      input.on({ event: "valueChanged", do: ({ value }) => log.push(value) }),
    );
    age.actor.perform({ action: "type", with: "12\n" });
    expect(log).toEqual([1, 1, 12, 12, 12]);
    page.body.content.add([
      {
        kind: "checkbox",
        attributes: { id: "c" },
        on: [{ event: "valueChanged", do: ({ checked }) => log.push(checked) }],
      },
    ]);
    page.get("checkbox#c").actor.perform({ action: "click" });
    expect(log.at(-1)).toBe(true);
  });

  it("can only be skipped or stopped when that does something", () => {
    const page = openManual();
    const found: Record<string, string> = {};
    for (const event of [
      ...(["click", "pointerDown", "pointerMove", "pointerUp", "pointerEnter"] as const),
      ...(["pointerLeave", "keyDown", "keyUp", "valueChanging", "valueChanged"] as const),
      ...(["focused", "unfocused"] as const),
    ]) {
      const write = (one: object): void => {
        found[event] = ["skipBrowserAction", "stopPropagation"]
          .filter((name) => name in one)
          .join();
      };
      page.get("input#name").on({ event, do: write });
    }
    const { actor } = page.get("input#name");
    actor.perform({ action: "pointerMove" });
    actor.perform({ action: "click" });
    actor.perform({ action: "type", with: "a\n" });
    page.get("input#other").actor.perform({ action: "click" });
    const both = "skipBrowserAction,stopPropagation";
    expect(found).toEqual({
      click: both,
      pointerDown: both,
      pointerMove: both,
      pointerUp: both,
      keyDown: both,
      keyUp: both,
      valueChanging: "stopPropagation",
      valueChanged: "stopPropagation",
      pointerEnter: "",
      pointerLeave: "",
      focused: "",
      unfocused: "",
    });
  });

  it("are declared with a shortcut for each listener", () => {
    const page = openManual();
    const log: string[] = [];
    page.body.content.add([
      {
        kind: "textarea",
        attributes: { id: "t" },
        on: [
          { event: "keyDown", key: "Control+Enter", do: () => log.push("send") },
          { event: "keyDown", key: "Escape", do: ({ key }) => log.push(key) },
        ],
      },
      {
        kind: "textarea",
        attributes: { id: "u" },
        on: [{ event: "keyDown", do: ({ key }) => log.push(`all ${key}`) }],
      },
    ]);
    page.get("textarea#t").actor.perform({ action: "press", with: "Control+Enter" });
    page.get("textarea#t").actor.perform({ action: "press", with: "Enter" });
    page.get("textarea#t").actor.perform({ action: "press", with: "Escape" });
    page.get("textarea#u").actor.perform({ action: "press", with: "Tab" });
    expect(log).toEqual(["send", "Escape", "all Tab"]);
  });

  it("say what the pointer enters and leaves", () => {
    const page = openManual();
    const log: string[] = [];
    page.body.on({
      event: "pointerEnter",
      where: "form, button, b, input",
      do: ({ listenedElement, button }) => log.push(`+${listenedElement.id}${button ?? ""}`),
    });
    page.body.on({
      event: "pointerLeave",
      where: "form, button, b, input",
      do: ({ listenedElement, buttonNumber }) =>
        log.push(`-${listenedElement.id}${buttonNumber ?? ""}`),
    });
    page
      .get("button#save")
      .on({ event: "pointerEnter", do: ({ position }) => log.push(`x${position.x}`) });
    page.get("b#icon").actor.perform({ action: "pointerMove", with: { position: { x: 5 } } });
    page.get("b#icon").actor.perform({ action: "pointerMove" });
    page.get("button#save").actor.perform({ action: "click" });
    page.get("input#other").actor.perform({ action: "click" });
    page.get("input#other").on({ event: "pointerLeave", do: () => log.push("removed: never") });
    page.get("input#other").remove();
    page.actor.perform({ action: "pointerMove" });
    expect(log).toEqual(["+form", "+save", "x5", "+icon", "-icon", "-save", "-form", "+other"]);
  });

  it("open and close a details from its first summary", () => {
    const page = openManual();
    const more = page.get("details#more");
    const states = [
      () => page.get("summary#sum").actor.perform({ action: "click" }),
      () => page.get("b#bold").actor.perform({ action: "click" }),
      () => page.get("a#link").actor.perform({ action: "click" }),
      () => page.get("summary#second").actor.perform({ action: "click" }),
      () => page.get("p#p").actor.perform({ action: "click" }),
      () => {
        page.get("summary#sum").on({ event: "click", do: (event) => event.skipBrowserAction() });
        page.get("summary#sum").actor.perform({ action: "click" });
      },
    ].map((act) => {
      act();
      return more.open;
    });
    expect(states).toEqual([true, false, false, false, false, false]);
    page.get("summary#sum").focus();
    const onUnfocused = vi.fn();
    page.get("summary#sum").on({ event: "unfocused", do: onUnfocused });
    page.get("summary#sum").unfocus();
    expect(onUnfocused).toHaveBeenCalledOnce();
  });

  it("forget the focus of what moves or is removed, without an event", () => {
    const page = openManual();
    const name = page.get("input#name");
    const onUnfocused = vi.fn();
    name.on({ event: "unfocused", do: onUnfocused });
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
    expect(() => openManual().actor.perform({ action: "press", with: 1 as never })).toThrow(
      /^A shortcut must be a key/,
    );
  });

  it("refuse a wrong button", () => {
    const { actor } = openManual().get("p#p");
    expect(() =>
      actor.perform({ action: "pointerDown", with: { button: "left" as "middle" } }),
    ).toThrow(
      new TypeError('The button must be "primary", "middle", "secondary" or "extra", not "left"'),
    );
    for (const buttonNumber of [undefined, 3, 4.5]) {
      expect(() =>
        actor.perform({
          action: "pointerDown",
          with: { button: "extra", buttonNumber: buttonNumber as 4 },
        }),
      ).toThrow(
        new TypeError(
          `The buttonNumber of an "extra" button must be a whole number over 3, not ${buttonNumber}`,
        ),
      );
    }
  });
});
