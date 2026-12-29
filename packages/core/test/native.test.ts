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
    const item = other.createElement("li");
    page.getElement("ul", { id: "list" }).append(item);
    expect(other.getElement("ul", { id: "list" }).getElements("li")).toEqual([item]);
  });

  it("has no user", () => {
    const { page } = open();
    expect(page).not.toHaveProperty("user");
    expect(page.body).not.toHaveProperty("user");
  });
});

describe("native events", () => {
  it("give what the browser says", () => {
    const { page, window } = open('<button id="save">Save</button>');
    const save = page.getElement("button", { id: "save" });
    const details = { ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true };
    const onKey = vi.fn();
    const onPointer = vi.fn();
    page.onKeyDown(onKey);
    page.onKeyUp(onKey);
    page.onClick(onPointer);
    page.onPointerDown(onPointer);
    page.onPointerMove(onPointer);
    page.onPointerUp(onPointer);
    const keyDetails = { ...details, key: "S", repeat: true };
    send(window, "save", new window.KeyboardEvent("keydown", keyDetails));
    send(window, "save", new window.KeyboardEvent("keyup", keyDetails));
    const pointer = { ...details, clientX: 3, clientY: 4, button: 2 };
    for (const type of ["click", "pointerdown", "pointermove", "pointerup"]) {
      send(window, "save", new window.PointerEvent(type, pointer));
    }
    const common = {
      target: save,
      ctrlKey: true,
      shiftKey: true,
      altKey: false,
      metaKey: false,
      preventDefault: expect.any(Function),
      stopPropagation: expect.any(Function),
    };
    expect(onKey.mock.calls).toEqual(
      Array.from({ length: 2 }, () => [{ ...common, key: "S", repeat: true }]),
    );
    expect(onPointer.mock.calls).toEqual(
      Array.from({ length: 4 }, () => [{ ...common, clientX: 3, clientY: 4, button: 2 }]),
    );
  });

  it("can be prevented and stopped", () => {
    const { page, window } = open('<input id="name">');
    const name = page.getElement("input", { id: "name" });
    const onPage = vi.fn();
    page.onInput(onPage);
    page.onChange(onPage);
    const create = (type: string): unknown =>
      new window.Event(type, { bubbles: true, cancelable: true });
    expect(send(window, "name", create("input"))).toBe(true);
    name.onInput((event) => event.preventDefault());
    expect(send(window, "name", create("input"))).toBe(false);
    expect(onPage).toHaveBeenCalledTimes(2);
    name.onChange((event) => event.stopPropagation());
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
    page.onClick(({ target }) => targets.push(target));
    const click = (): unknown => new window.PointerEvent("click", { bubbles: true });
    send(window, "icon", click());
    send(window, "card", click());
    (document as unknown as { dispatchEvent(event: unknown): void }).dispatchEvent(click());
    expect(targets).toEqual([page.getElement("button", { id: "save" }), page.body, page.body]);
    expect(page.getElements("a")).toEqual([]);
    expect(() => page.getElement("a", { id: "icon" })).toThrow(
      'The element "icon" is a <a>, which has no kind',
    );
    expect(() => page.getElement("p", { id: "card" })).toThrow("is a <my-card>, which has no kind");
  });

  it("follow an input whose type other code changes", () => {
    const { page, window } = open('<input id="field">');
    const field = page.getElement("input", { id: "field" });
    window.document.getElementById("field").type = "checkbox";
    const checkbox = page.getElement("checkbox", { id: "field" });
    expect(checkbox).not.toBe(field);
    expect(page.getElement("checkbox", { id: "field" })).toBe(checkbox);
  });

  it("ignore a key without a name, which Chrome sends when it fills a field", () => {
    const { page, window } = open('<input id="name">');
    const onKey = vi.fn();
    page.onKeyDown(onKey);
    page.onKeyDown("Enter", onKey);
    page.onKeyDown("S", onKey);
    page.onKeyUp(onKey);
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
