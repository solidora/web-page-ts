import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createWebPageProvider, type IWebPageProvider, type Shortcut } from "../src/index.ts";
import { countShortcuts } from "./shortcuts.ts";
import { closeWindow, type ITestWindow, openWindow } from "./jsdom.ts";

const open = (html = ""): { readonly page: IWebPageProvider; readonly window: ITestWindow } => {
  const window = openWindow(html);
  return { window, page: createWebPageProvider().asNative().create() };
};

/** Sends an event of the browser to the element with this id. */
const send = ({ document }: ITestWindow, id: string, event: unknown): boolean =>
  document.getElementById(id).dispatchEvent(event);

afterEach(() => {
  closeWindow();
  vi.unstubAllGlobals();
});

describe("the native builder", () => {
  it("needs a page", () => {
    const builder = createWebPageProvider().asNative();
    expect(() => builder.create()).toThrow(
      new TypeError(
        "There is no page here: the native provider needs a browser. In tests, use @solidora/web-page/deterministic",
      ),
    );
  });

  it("says that the body isn't there yet", () => {
    vi.stubGlobal("document", { body: null, addEventListener: () => {} });
    const page = createWebPageProvider().asNative().create();
    expect(() => page.body).toThrow(
      new Error("The page has no body yet: load this code as a module, or after the body"),
    );
  });

  it("gives the same page each time", () => {
    const { page } = open('<ul id="list"></ul>');
    const other = createWebPageProvider().asNative().create();
    const item = other.create("li");
    page.get("ul#list").content.add([item]);
    expect(other.get("ul#list").getAll("li")).toEqual([item]);
  });

  it("has no actor", () => {
    const { page } = open();
    expect(page).not.toHaveProperty("actor");
    expect(page.body).not.toHaveProperty("actor");
  });
});

describe("native events", () => {
  it("give what the browser says", () => {
    const { page, window } = open('<button id="save">Save</button>');
    const save = page.get("button#save");
    const details = { ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true };
    const onKey = vi.fn();
    const onPointer = vi.fn();
    page.body.on({ event: "keyDown", do: onKey });
    page.body.on({ event: "keyUp", do: onKey });
    page.body.on({ event: "click", do: onPointer });
    page.body.on({ event: "pointerDown", do: onPointer });
    page.body.on({ event: "pointerMove", do: onPointer });
    page.body.on({ event: "pointerUp", do: onPointer });
    const keyDetails = { ...details, key: "S", repeat: true };
    send(window, "save", new window.KeyboardEvent("keydown", keyDetails));
    send(window, "save", new window.KeyboardEvent("keyup", keyDetails));
    const pointer = { ...details, clientX: 3, clientY: 4, button: 2 };
    for (const type of ["click", "pointerdown", "pointermove", "pointerup"]) {
      send(window, "save", new window.PointerEvent(type, pointer));
    }
    const common = {
      listenedElement: page.body,
      triggeringElement: save,
      modifiers: { control: true, alt: false, shift: true, meta: false },
      skipBrowserAction: expect.any(Function),
      stopPropagation: expect.any(Function),
    };
    expect(onKey.mock.calls).toEqual(
      Array.from({ length: 2 }, () => [{ ...common, key: "S", isRepeated: true }]),
    );
    const button = { position: { x: 3, y: 4 }, button: "secondary", buttonNumber: 3 };
    expect(onPointer.mock.calls).toEqual(
      Array.from({ length: 4 }, () => [{ ...common, ...button }]),
    );
  });

  it("can be skipped and stopped", () => {
    const { page, window } = open('<input id="name">');
    const name = page.get("input#name");
    const onPage = vi.fn();
    page.body.on({ event: "click", do: onPage });
    page.body.on({ event: "valueChanged", do: onPage });
    const create = (type: string): unknown =>
      new window.Event(type, { bubbles: true, cancelable: true });
    expect(send(window, "name", create("click"))).toBe(true);
    name.on({ event: "click", do: (event) => event.skipBrowserAction() });
    expect(send(window, "name", create("click"))).toBe(false);
    expect(onPage).toHaveBeenCalledTimes(2);
    name.on({ event: "valueChanged", do: (event) => event.stopPropagation() });
    expect(send(window, "name", create("change"))).toBe(true);
    expect(onPage).toHaveBeenCalledTimes(2);
  });

  it("have a target that is one of our kinds", () => {
    const { page, window } = open('<button id="save"></button><my-card id="card"></my-card>');
    const { document } = window;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "a");
    icon.id = "icon";
    document.getElementById("save").append(icon);
    const targets: unknown[] = [];
    page.body.on({
      event: "click",
      do: ({ triggeringElement }) => targets.push(triggeringElement),
    });
    const click = (): unknown => new window.PointerEvent("click", { bubbles: true });
    send(window, "icon", click());
    send(window, "card", click());
    (document as unknown as { dispatchEvent(event: unknown): void }).dispatchEvent(click());
    expect(targets).toEqual([page.get("button#save"), page.body, page.body]);
    expect(page.body.getAll("a")).toEqual([]);
    expect(() => page.get("a#icon")).toThrow('The element "icon" is a <a>, which has no kind');
    expect(() => page.get("p#card")).toThrow("is a <my-card>, which has no kind");
  });

  it("find nothing with a selector in what isn't an element, and have no value outside of a field", () => {
    const { page, window } = open('<p id="p" contenteditable><svg id="svg"></svg><b></b></p>');
    const document = window.document as unknown as { dispatchEvent(event: unknown): void };
    const onClick = vi.fn();
    page.body.on({ event: "click", where: "p", do: onClick });
    document.dispatchEvent(new window.PointerEvent("click"));
    expect(onClick).not.toHaveBeenCalled();
    const onValueChanging = vi.fn();
    page.body.on({ event: "valueChanging", do: onValueChanging });
    send(window, "p", new window.Event("input", { bubbles: true }));
    expect(onValueChanging.mock.calls[0][0]).not.toHaveProperty("value");
    const p = page.get("p#p");
    expect(p.content.getAll().map(({ kind }) => kind)).toEqual(["b"]);
    // Yet it is there, for an index.
    p.content.addAt(1, "i");
    expect(p.content.getAll().map(({ kind }) => kind)).toEqual(["i", "b"]);
  });

  it("follow an input whose type other code changes", () => {
    const { page, window } = open('<input id="field">');
    const field = page.get("input#field");
    window.document.getElementById("field").type = "checkbox";
    const checkbox = page.get("checkbox#field");
    expect(checkbox).not.toBe(field);
    expect(page.get("checkbox#field")).toBe(checkbox);
  });

  it("ignore a key without a name, which Chrome sends when it fills a field", () => {
    const { page, window } = open('<input id="name">');
    const onKey = vi.fn();
    page.body.on({ event: "keyDown", do: onKey });
    page.body.on({ event: "keyDown", key: "Enter", do: onKey });
    page.body.on({ event: "keyDown", key: "S", do: onKey });
    page.body.on({ event: "keyUp", do: onKey });
    send(window, "name", new window.Event("keydown", { bubbles: true }));
    send(window, "name", new window.Event("keyup", { bubbles: true }));
    expect(onKey).not.toHaveBeenCalled();
  });
});

describe("native shortcuts", () => {
  const ALL: readonly Shortcut[] = [
    "S",
    "Shift+S",
    "Control+S",
    "Control+Alt+S",
    "Alt+S",
    "Meta+S",
    "ControlOrMeta+S",
    "1",
    "Shift+1",
    "Space",
    "Enter",
    "F1",
    "F12",
  ];

  const calledBy = (platform: string | undefined, event: object): readonly Shortcut[] => {
    vi.stubGlobal("navigator", platform === undefined ? undefined : { platform });
    const { page, window } = open('<input id="name">');
    return countShortcuts(page, ALL, () => {
      send(window, "name", new window.KeyboardEvent("keydown", { bubbles: true, ...event }));
    });
  };

  it.each<[string, object, readonly Shortcut[]]>([
    ["a letter", { key: "s", code: "KeyS" }, ["S"]],
    ["a capital letter", { key: "S", code: "KeyS", shiftKey: true }, ["Shift+S"]],
    ["Control", { key: "s", ctrlKey: true }, ["Control+S", "ControlOrMeta+S"]],
    ["Control and Alt", { key: "s", ctrlKey: true, altKey: true }, ["Control+Alt+S"]],
    ["the Windows key", { key: "s", metaKey: true }, ["Meta+S"]],
    ["another letter", { key: "d", code: "KeyD" }, []],
    ["another letter at the place of S", { key: "o", code: "KeyS" }, []],
    ["a symbol at the place of S", { key: ";", code: "KeyS" }, []],
    ["a letter of another alphabet", { key: "ы", code: "KeyS" }, ["S"]],
    ["a letter of another alphabet elsewhere", { key: "в", code: "KeyD" }, []],
    ["the space bar", { key: " ", code: "Space" }, ["Space"]],
    ["Enter", { key: "Enter", code: "Enter" }, ["Enter"]],
    ["F12", { key: "F12", code: "F12" }, ["F12"]],
    ["a digit", { key: "1", code: "Digit1" }, ["1"]],
    ["a digit of the numeric keypad", { key: "1", code: "Numpad1" }, ["1"]],
    ["a digit that needs Shift", { key: "&", code: "Digit1" }, ["1"]],
    ["Shift and a digit", { key: "!", code: "Digit1", shiftKey: true }, ["Shift+1"]],
    ["another digit", { key: "é", code: "Digit2" }, []],
    ["the Enter of an input method", { key: "Enter", isComposing: true }, []],
    [
      "a character typed with Alt Graph",
      { key: "ś", code: "KeyS", ctrlKey: true, altKey: true, modifierAltGraph: true },
      [],
    ],
    [
      "another character with Control and Alt",
      { key: "ß", code: "KeyS", ctrlKey: true, altKey: true },
      ["Control+Alt+S"],
    ],
  ])("on a PC, follow %s", (_, event, expected) => {
    expect(calledBy("Win32", event)).toEqual(expected);
  });

  it.each<[string, object, readonly Shortcut[]]>([
    ["Command", { key: "s", metaKey: true }, ["Meta+S", "ControlOrMeta+S"]],
    ["Control", { key: "s", ctrlKey: true }, ["Control+S"]],
    ["Option", { key: "ß", code: "KeyS", altKey: true, modifierAltGraph: true }, ["Alt+S"]],
    ["a dead key", { key: "Dead", code: "KeyS", altKey: true }, ["Alt+S"]],
    ["another dead key", { key: "Dead", code: "KeyE", altKey: true }, []],
  ])("on a Mac, follow %s", (_, event, expected) => {
    expect(calledBy("MacIntel", event)).toEqual(expected);
  });

  it.each([
    ["iPhone", true],
    ["iPad", true],
    ["Linux x86_64", false],
    [undefined, false],
  ])("know what ControlOrMeta is on %s", (platform, isApple) => {
    expect(calledBy(platform, { key: "s", metaKey: true }).includes("ControlOrMeta+S")).toBe(
      isApple,
    );
  });
});

describe("the initial body of a native page", () => {
  it("only replaces what is there when there is one, each time", () => {
    const { document } = openWindow("<p>Loading</p>");
    createWebPageProvider().asNative().create();
    expect(document.body.innerHTML).toBe("<p>Loading</p>");
    const builder = createWebPageProvider().asNative((native) =>
      native.withInitialBody([]).withInitialBody((body) => body.withText("Hello ").with("b")),
    );
    expect(document.body.innerHTML).toBe("<p>Loading</p>");
    const page = builder.create();
    expect(document.body.innerHTML).toBe("Hello <b></b>");
    page.body.content.addText("!");
    builder.create();
    expect(document.body.innerHTML).toBe("Hello <b></b>");
  });

  it("refuses what is wrong before any page changes", () => {
    const { document } = openWindow("<p>Loading</p>");
    const builder = createWebPageProvider();
    const twice = { kind: "p", attributes: { id: "a" } } as const;
    expect(() => builder.asNative((native) => native.withInitialBody([twice, twice]))).toThrow(
      new TypeError('Two elements have the id "a"'),
    );
    expect(() => builder.asNative("x" as never)).toThrow(
      new TypeError(
        'asNative() takes a function, e.g. (native) => native.withInitialBody([{ kind: "button" }])',
      ),
    );
    const list = { kind: "select", attributes: { value: "x" } } as const;
    expect(() => builder.asNative((native) => native.withInitialBody([list])).create()).toThrow(
      new TypeError('This select has no option "x"'),
    );
    expect(document.body.innerHTML).toBe("<p>Loading</p>");
  });
});
