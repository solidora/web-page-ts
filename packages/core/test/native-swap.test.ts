import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createWebPageProvider, type IPreparedSwap, type IWebPageProvider } from "../src/index.ts";
import type { AnyElement } from "../src/types.ts";
import { record } from "./record.ts";
import { recordFocus } from "./record-focus.ts";
import { closeWindow, openWindow } from "./jsdom.ts";

// What only a browser's page has. The same steps were run with real input and layout in Chrome 137
// and Firefox 141: before changing what is expected here, check it there too.

interface IFakeNode {
  readonly id: string;
  readonly style: Record<string, string> & { readonly cssText: string };
  readonly children: ArrayLike<IFakeNode>;
  readonly parentElement: IFakeNode | null;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  readonly selectionDirection: string;
  readonly isConnected: boolean;
  value: string;
  checked: boolean;
  files: unknown;
  scrollTop: number;
  scrollLeft: number;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  dispatchEvent(event: unknown): boolean;
  setSelectionRange(start: number, end: number, direction?: string): void;
  focus(): void;
  blur(): void;
}

interface IFakeWindow {
  readonly document: {
    readonly activeElement: IFakeNode;
    readonly body: { innerHTML: string };
    getElementById(id: string): IFakeNode;
    querySelectorAll(selector: string): ArrayLike<IFakeNode>;
    createElementNS(namespace: string, name: string): IFakeNode;
  };
  readonly Element: { readonly prototype: object };
  readonly Event: new (type: string, init?: object) => unknown;
  readonly MouseEvent: new (type: string, init?: object) => unknown;
  readonly FormData: new (form: unknown) => Iterable<readonly [string, string]>;
  getComputedStyle: unknown;
  setTimeout: unknown;
  requestAnimationFrame: ((callback: () => void) => void) | undefined;
}

const px = (value: string | null | undefined): number => Number.parseFloat(value ?? "") || 0;

const DEFAULTS: Readonly<Record<string, string>> = { "z-index": "auto", "overflow-y": "visible" };

/** The style of an element: its own, or what its "data-" attributes say of the CSS of the page. */
const styleOf = (dom: IFakeNode, name: string): string =>
  (dom.style as unknown as { getPropertyValue(name: string): string }).getPropertyValue(name) ||
  (dom.getAttribute(`data-${name}`) ?? DEFAULTS[name] ?? "");

/** As a browser: the borders and the padding are around the height, but for "border-box". */
function heightOf(dom: IFakeNode): number {
  const around =
    styleOf(dom, "box-sizing") === "border-box"
      ? 0
      : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"]
          .map((name) => px(styleOf(dom, name)))
          .reduce((sum, length) => sum + length);
  const height = styleOf(dom, "height");
  if (height !== "") return px(height) + around;
  // Some have a height that the CSS says for their id.
  const byId = dom.id === "" ? null : dom.getAttribute("data-height-by-id");
  return px(byId ?? dom.getAttribute("data-content"));
}

/** One under the other, as a browser does with blocks, or in a row. */
function boxOf(dom: IFakeNode): { top: number; left: number; bottom: number; height: number } {
  const parent = dom.parentElement;
  const isRoot = parent === null || parent.getAttribute("data-layout") === null;
  let top = 100;
  let left = 10;
  const box = { top, left, bottom: 0, height: heightOf(dom) };
  if (!isRoot) {
    const gap = px(parent.getAttribute("data-gap"));
    for (const child of Array.from(parent.children)) {
      const start = top + px(styleOf(child, "margin-top"));
      if (child === dom) Object.assign(box, { top: start, left });
      top = start + heightOf(child) + px(styleOf(child, "margin-bottom")) + gap;
      if (parent.getAttribute("data-layout") === "row") left += 50;
    }
  } else if (dom.getAttribute("data-layout") !== null) {
    const gap = px(dom.getAttribute("data-gap"));
    box.height = Array.from(dom.children)
      .map((one) => px(styleOf(one, "margin-top")) + heightOf(one) + gap)
      .reduce((sum, length) => sum + length);
    box.height += Array.from(dom.children)
      .map((one) => px(styleOf(one, "margin-bottom")))
      .reduce((sum, length) => sum + length);
  }
  return { ...box, bottom: box.top + box.height };
}

let window: IFakeWindow;

function open(html: string): IWebPageProvider {
  window = openWindow(html) as unknown as IFakeWindow;
  Object.assign(window.Element.prototype, {
    getBoundingClientRect(this: IFakeNode) {
      return boxOf(this);
    },
  });
  window.getComputedStyle = (dom: IFakeNode) => ({
    getPropertyValue: (name: string) => styleOf(dom, name),
  });
  window.setTimeout = (callback: () => void, delay: number) => setTimeout(callback, delay);
  window.requestAnimationFrame = (callback) => void setTimeout(callback, 16);
  return createWebPageProvider().asNative().create();
}

const byId = (id: string): IFakeNode => window.document.getElementById(id);
const all = (selector: string): readonly IFakeNode[] =>
  Array.from(window.document.querySelectorAll(selector));

const send = (dom: IFakeNode, type: string): void => {
  dom.dispatchEvent(new window.Event(type, { bubbles: true }));
};

const mouse = (dom: IFakeNode, type: string, init: object = {}): void => {
  dom.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
};

/** As the browser does when the user types. */
const type = (id: string, value: string): void => {
  byId(id).focus();
  byId(id).value = value;
  send(byId(id), "input");
};

/** Lets the frame of a preparation or of a swap pass, and what the browser does just after it. */
const FRAME = 17;
const passFrame = (): Promise<unknown> => vi.advanceTimersByTimeAsync(FRAME);

async function prepare<T extends AnyElement>(
  element: T,
  fill: (next: T) => void,
): Promise<IPreparedSwap<T>> {
  const prepared = element.prepareSwap(fill as never) as Promise<IPreparedSwap<never>>;
  await passFrame();
  return prepared;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  closeWindow();
});

const boxes = (): readonly unknown[] =>
  ["before", "after"].map((id) => [boxOf(byId(id)).top, boxOf(byId(id)).left]);

const layout = (section: string, parent = "data-layout"): string =>
  `<div id="box" ${parent}><p id="before" data-content="20"></p>` +
  `<section id="s" ${section}></section><p id="after" data-content="20"></p></div>`;

/** Swaps the section for one with this content, and says where things are at each step. */
async function follow(
  html: string,
  content: string,
): Promise<Record<"start" | "ready" | "shown" | "end", readonly unknown[]>> {
  const page = open(html);
  const start = boxes();
  const prepared = await prepare(page.getElement("section#s"), (next) =>
    next.setAttribute("data-content", content),
  );
  const ready = [...boxes(), all("section").map((dom) => [boxOf(dom).top, boxOf(dom).height])];
  prepared.swap();
  const shown = [...boxes(), boxOf(byId("s")).top];
  await passFrame();
  expect(all("section").map((dom) => dom.getAttribute("style"))).toEqual([null]);
  return { start, ready, shown, end: [...boxes(), boxOf(byId("s")).top] };
}

describe("a new version, drawn in advance", () => {
  const MARGINS = 'data-content="50" data-margin-top="7" data-margin-bottom="9"';
  const PADDING =
    'data-content="50" data-padding-top="1" data-padding-bottom="2" data-border-top-width="3" data-border-bottom-width="4"';

  it.each([
    ["with the same height", layout('data-content="50"'), "50", 50, 190],
    ["that is higher", layout('data-content="50"'), "300", 50, 440],
    ["that is lower", layout('data-content="50"'), "5", 50, 145],
    ["with margins", layout(MARGINS), "80", 50, 236],
    ["with a padding", layout(PADDING), "80", 50, 220],
    ["in a border box", layout(`${PADDING} data-box-sizing="border-box"`), "80", 50, 220],
    ["with a gap", layout('data-content="50"', "data-layout data-gap=10"), "80", 50, 240],
    ["that has nothing after it", layout('data-content="50"'), "80", 50, 220],
  ])("%s moves nothing until it is shown", async (_, html, content, height) => {
    const { start, ready, shown, end } = await follow(html, content);
    const top = (ready[2] as number[][])[0][0];
    expect(ready).toEqual([
      ...start,
      [
        [top, height],
        [top, height],
      ],
    ]);
    // At once, everything is where it stays.
    expect(shown).toEqual(end);
    expect(end[2]).toBe(top);
  });

  it("ends up as high as it is", async () => {
    const { end } = await follow(layout('data-content="50"'), "300");
    expect(end).toEqual([[100, 10], [420, 10], 120]);
  });

  it("works for the last element of its parent", async () => {
    const page = open(
      '<div id="box" data-layout><section id="s" data-content="50"></section></div>',
    );
    const prepared = await prepare(page.getElement("section#s"), (next) =>
      next.setAttribute("data-content", "80"),
    );
    expect([boxOf(byId("box")).height, all("section").length]).toEqual([50, 2]);
    prepared.swap();
    expect([boxOf(byId("box")).height, boxOf(byId("s")).top]).toEqual([80, 100]);
  });

  it("stays in place when the CSS uses the ids", async () => {
    const html = layout('data-content="70" data-height-by-id="50"');
    const { start, shown, end } = await follow(html, "30");
    expect(start).toEqual([
      [100, 10],
      [170, 10],
    ]);
    expect(shown).toEqual(end);
  });

  it("isn't drawn in advance where it can't be over the old one", async () => {
    const page = open(layout('data-content="50"', 'data-layout="row"'));
    const start = boxes();
    const prepared = await prepare(page.getElement("section#s"), (next) =>
      next.setAttribute("data-content", "80"),
    );
    expect([boxes(), all("section").length]).toEqual([start, 1]);
    prepared.swap();
    expect(all("section").map((dom) => [dom.getAttribute("style"), dom.id])).toEqual([[null, "s"]]);
    expect(boxOf(byId("s")).height).toBe(80);
  });

  it("is hidden from the user, but not from the browser", async () => {
    const page = open('<div id="box"><section id="s" style="opacity: 0.5"></section></div>');
    const prepared = await prepare(page.getElement("section#s"), () => {});
    const [old, next] = all("section");
    const seen = (dom: IFakeNode): readonly unknown[] => [
      dom.getAttribute("inert"),
      ...["opacity", "will-change", "pointer-events", "transition"].map((name) =>
        styleOf(dom, name),
      ),
    ];
    expect(seen(next)).toEqual(["", "0.001", "opacity", "none", "none"]);
    expect(seen(old)).toEqual([null, "0.5", "opacity", "", ""]);
    prepared.swap();
    expect(seen(next)).toEqual(["", "1", "opacity", "none", "none"]);
    expect(seen(old)).toEqual([null, "0.001", "opacity", "", "none"]);
    await passFrame();
    expect(all("section")).toEqual([next]);
    expect(next.getAttribute("style")).toBe("opacity: 0.5;");
    expect(next.getAttribute("inert")).toBeNull();
  });

  it("puts back the styles of a version that is forgotten", async () => {
    const page = open('<section id="s" inert style="height: 5px !important"></section>');
    let next = page.getElement("section#s");
    const old = next;
    const prepared = await prepare(old, (version) => {
      next = version;
    });
    prepared.dispose();
    for (const element of [old, next]) {
      expect(element.getAttribute("style")).toBe("height: 5px !important;");
      expect(element.inert).toBe(true);
    }
    expect(all("section")).toHaveLength(1);
  });

  it("doesn't give its own layer to a version that has some", async () => {
    const page = open('<section id="s"><b data-z-index="2"></b></section>');
    await prepare(page.getElement("section#s"), () => {});
    expect(styleOf(byId("s"), "will-change")).toBe("");
  });

  it("scrolls by itself if it did", async () => {
    const page = open(
      '<section id="s" data-overflow-y="auto"></section><section id="t"></section>',
    );
    await prepare(page.getElement("section#s"), () => {});
    await prepare(page.getElement("section#t"), () => {});
    const [, first, , second] = all("section");
    expect([first, second].map((dom) => styleOf(dom, "overflow"))).toEqual(["", "clip"]);
  });
});

describe("the frame of a swap", () => {
  it("is waited for", async () => {
    const page = open('<section id="s"></section>');
    const ready = vi.fn();
    const preparing = page
      .getElement("section#s")
      .prepareSwap(() => {})
      .then((prepared) => {
        ready();
        return prepared;
      });
    await vi.advanceTimersByTimeAsync(FRAME - 1);
    expect(ready).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ready).toHaveBeenCalledOnce();
    (await preparing).swap();
    expect(all("section")).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(FRAME - 1);
    expect(all("section")).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(all("section")).toHaveLength(1);
  });

  it.each([
    ["has none, as it isn't visible", () => {}],
    ["can't say it", undefined],
  ])("is not waited for more than 100 ms when the page %s", async (_, request) => {
    const page = open('<section id="s"></section>');
    window.requestAnimationFrame = request;
    const ready = vi.fn();
    void page
      .getElement("section#s")
      .prepareSwap(() => {})
      .then(ready);
    await vi.advanceTimersByTimeAsync(99);
    expect(ready).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ready).toHaveBeenCalledOnce();
  });

  it("isn't waited for when the code needs the new version", async () => {
    const page = open('<section id="s"><input id="name"><p id="p"></p></section>');
    const fill = (next: { append(...children: AnyElement[]): void }): void => {
      const name = page.createElement("input");
      name.id = "name";
      next.append(name);
    };
    (await prepare(page.getElement("section#s"), fill)).swap();
    page.getElement("input#name").focus();
    expect([all("section").length, window.document.activeElement === byId("name")]).toEqual([
      1,
      true,
    ]);
    const second = prepare(page.getElement("section#s"), fill);
    (await second).swap();
    const third = page.getElement("section#s").prepareSwap(fill);
    await vi.advanceTimersByTimeAsync(0);
    expect(all("section")).toHaveLength(2);
    await passFrame();
    const shown = (await third).swap();
    shown.remove();
    expect(all("section")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(all("section")).toHaveLength(0);
  });

  it("gives nothing of its own to a version prepared before the frame ends", async () => {
    const page = open('<section id="s" style="color: red"></section>');
    for (let count = 0; count < 3; count++) {
      (await prepare(page.getElement("section#s"), () => {})).swap();
    }
    await passFrame();
    expect(all("section")).toHaveLength(1);
    expect(byId("s").style.cssText).toBe("color: red;");
    expect(page.getElement("section#s").inert).toBe(false);
  });

  it("ends the other versions of the same element", async () => {
    const page = open('<section id="s"></section>');
    const old = page.getElement("section#s");
    const [first] = [await prepare(old, () => {}), await prepare(old, () => {})];
    expect(all("section")).toHaveLength(3);
    first.swap();
    await passFrame();
    expect(all("section")).toHaveLength(1);
  });

  it("isn't needed to remove what is waiting", async () => {
    const page = open('<section id="s"></section>');
    const old = page.getElement("section#s");
    await prepare(old, () => {});
    old.remove();
    expect(all("section")).toHaveLength(0);
  });
});

describe("the fields of a version that waits", () => {
  it("are in no form and no group of radio buttons", async () => {
    const page = open(
      '<form id="f"><section id="s"><input name="a" value="1">' +
        '<input type="radio" name="r" value="x" checked></section></form>',
    );
    const read = (): string =>
      Array.from(new window.FormData(byId("f")), (pair) => pair.join("=")).join("&");
    const prepared = await prepare(page.getElement("section#s"), (next) => {
      const a = page.createElement("input");
      a.name = "a";
      a.value = "2";
      const r = page.createElement("radio");
      r.name = "r";
      r.value = "y";
      r.checked = true;
      const city = page.createElement("select");
      city.name = "city";
      const notes = page.createElement("textarea");
      notes.name = "notes";
      next.append(a, r, city, notes);
    });
    expect(read()).toBe("a=1&r=x");
    prepared.swap();
    expect(read()).toBe("a=2&r=y&notes=");
    await passFrame();
    expect(read()).toBe("a=2&r=y&notes=");
    expect(byId("s").children[0].getAttribute("form")).toBeNull();
  });
});

const FIELDS =
  '<section id="s"><button id="save"><b>Save</b></button><button id="off"></button>' +
  '<input id="name"><input id="age" type="number"><input id="file" type="file">' +
  '<input id="done" type="checkbox"><input id="red" type="radio">' +
  '<select id="city"><option value="a"></option><option value="b"></option></select>' +
  '<select id="tags" multiple><option value="a"></option><option value="b"></option><option value="c"></option></select>' +
  '<div id="list"></div><i>x</i></section><button id="out"></button>';

const fillFields =
  (page: IWebPageProvider) =>
  (next: AnyElement): void => {
    const create = <T extends AnyElement>(element: T, id: string): T => {
      element.id = id;
      next.append(element);
      return element;
    };
    const option = (value: string): AnyElement => {
      const one = page.createElement("option");
      one.value = value;
      return one;
    };
    const save = create(page.createElement("button"), "save");
    save.append(page.createElement("b"));
    create(page.createElement("button"), "off").disabled = true;
    create(page.createElement("input"), "name").value = "new";
    create(page.createElement("input[type='number']"), "age");
    create(page.createElement("input[type='file']"), "file");
    create(page.createElement("checkbox"), "done");
    create(page.createElement("radio"), "red");
    create(page.createElement("select"), "city").append(option("a"), option("b"));
    const tags = create(page.createElement("select"), "tags");
    tags.multiple = true;
    tags.append(option("c"), option("b"), option("a"));
    create(page.createElement("div"), "list");
    next.append(page.createElement("i"));
  };

describe.each([
  ["drawn in advance", ""],
  ["that isn't", 'data-layout="row"'],
])("what the user did, in a version %s", (_, parent) => {
  let page: IWebPageProvider;
  let log: string[];
  const openFields = (): Promise<IPreparedSwap<AnyElement>> => {
    page = open(`<div id="box" ${parent}><p></p>${FIELDS}</div>`);
    log = [];
    record(log, page);
    return prepare(page.getElement("section#s") as AnyElement, fillFields(page));
  };

  it("stays in the fields", async () => {
    const prepared = await openFields();
    type("age", "12");
    type("name", "Ada");
    for (const id of ["done", "red"]) {
      byId(id).checked = true;
      send(byId(id), "input");
    }
    byId("city").value = "b";
    send(byId("city"), "input");
    // Only the browser creates a list of files.
    const files = new Map([[byId("file"), "a list"]]);
    Object.defineProperty(Object.getPrototypeOf(byId("file")), "files", {
      get(this: IFakeNode) {
        return files.get(this);
      },
      set(this: IFakeNode, list: string) {
        files.set(this, list);
      },
    });
    send(byId("file"), "input");
    prepared.swap();
    const read = (): readonly unknown[] => [
      byId("age").value,
      byId("name").value,
      byId("done").checked,
      byId("red").checked,
      byId("city").value,
      byId("file").files,
    ];
    expect(read()).toEqual(["12", "Ada", true, true, "b", "a list"]);
    await passFrame();
    expect(read()).toEqual(["12", "Ada", true, true, "b", "a list"]);
  });

  it("stays in a list with several choices, for those that it still has", async () => {
    const prepared = await openFields();
    const chosenIn = (): readonly string[] =>
      Array.from(byId("tags").children)
        .filter((one) => (one as unknown as { selected: boolean }).selected)
        .map(({ value }) => value);
    for (const one of Array.from(byId("tags").children).slice(1)) {
      Object.assign(one, { selected: true });
    }
    send(byId("tags"), "input");
    prepared.swap();
    expect(chosenIn()).toEqual(["c", "b"]);
  });

  it("is forgotten for what the new version doesn't have", async () => {
    await openFields();
    const prepared = await prepare(page.getElement("section#s") as AnyElement, (next) => {
      const tags = page.createElement("select");
      tags.id = "tags";
      const other = page.createElement("option");
      other.value = "z";
      tags.append(other);
      next.append(tags);
    });
    type("name", "Ada");
    byId("list").scrollTop = 30;
    send(byId("tags"), "input");
    prepared.swap();
    await passFrame();
    expect([byId("name"), byId("list"), byId("tags").value]).toEqual([null, null, "z"]);
  });

  it("stays where it is when the new version is forgotten", async () => {
    const prepared = await openFields();
    type("name", "Ada");
    prepared.dispose();
    await passFrame();
    expect([all("section").length, byId("name").value]).toEqual([1, "Ada"]);
    expect(window.document.activeElement).toBe(byId("name"));
  });

  it("doesn't replace what they didn't change", async () => {
    const prepared = await openFields();
    byId("name").value = "by the code";
    prepared.swap();
    await passFrame();
    expect(byId("name").value).toBe("new");
  });

  it("keeps the focus and the selection, without an event", async () => {
    const prepared = await openFields();
    type("name", "Ada Lovelace");
    byId("name").setSelectionRange(2, 5, "backward");
    recordFocus(log, page.getElement("input#name"));
    log.length = 0;
    prepared.swap();
    recordFocus(log, page.getElement("input#name"));
    await passFrame();
    const name = byId("name");
    expect(window.document.activeElement).toBe(name);
    expect([name.selectionStart, name.selectionEnd, name.selectionDirection]).toEqual([
      2,
      5,
      "backward",
    ]);
    expect(log).toEqual([]);
    byId("out").focus();
    expect(log).toEqual(["change:name=Ada Lovelace", "blur:name"]);
    byId("name").focus();
    byId("out").focus();
    expect(log.slice(2)).toEqual(["focus:name", "blur:name"]);
  });

  it("says once that a field changed", async () => {
    const prepared = await openFields();
    type("name", "Ada");
    prepared.swap();
    await passFrame();
    log.length = 0;
    // The browser does it itself when the user types again.
    type("name", "Ada L");
    send(byId("name"), "change");
    byId("out").focus();
    expect(log).toEqual(["input:name=Ada L", "change:name=Ada L"]);
  });

  it("says nothing for a field that they already left", async () => {
    const prepared = await openFields();
    type("name", "Ada");
    send(byId("name"), "change");
    prepared.swap();
    await passFrame();
    log.length = 0;
    byId("name").focus();
    byId("out").focus();
    expect(log).toEqual([]);
  });

  it("keeps the focus of a field without a selection, and of nothing else", async () => {
    const prepared = await openFields();
    byId("age").focus();
    prepared.swap();
    await passFrame();
    expect(window.document.activeElement).toBe(byId("age"));
    const again = await prepare(page.getElement("section#s") as AnyElement, () => {});
    again.swap();
    await passFrame();
    expect(window.document.activeElement).toBe(window.document.body);
  });

  it("keeps the scroll position", async () => {
    const prepared = await openFields();
    Object.assign(byId("list"), { scrollTop: 30 });
    Object.assign(byId("s"), { scrollLeft: 4 });
    Object.assign(byId("name"), { scrollLeft: 7 });
    prepared.swap();
    expect(
      ["list", "s", "name", "city"].map((id) => [byId(id).scrollTop, byId(id).scrollLeft]),
    ).toEqual([
      [30, 0],
      [0, 4],
      [0, 7],
      [0, 0],
    ]);
  });

  describe("with the pointer", () => {
    const swapDuring = async (press: () => IFakeNode, release: () => IFakeNode, button = 0) => {
      const prepared = await openFields();
      mouse(press(), "mousedown", { button });
      prepared.swap();
      await passFrame();
      const released = release();
      const details = { button, clientX: 3, clientY: 4, shiftKey: true };
      mouse(released, "mouseup", details);
      return released;
    };

    it("is a click on the same id", async () => {
      const clicks: unknown[] = [];
      await swapDuring(
        () => all("#save b")[0],
        () => all("#save b")[0],
      );
      page.onClick((event) => {
        const { target, clientX, clientY, button, shiftKey, ctrlKey } = event;
        clicks.push([target.id, clientX, clientY, button, shiftKey, ctrlKey]);
        event.preventDefault();
      });
      // What Firefox sends to the parent of both.
      mouse(byId("box"), "click");
      expect(clicks).toEqual([]);
      await vi.advanceTimersByTimeAsync(0);
      expect(clicks).toEqual([["save", 3, 4, 0, true, false]]);
      mouse(byId("save"), "click");
      expect(clicks).toHaveLength(2);
    });

    it.each<[string, () => IFakeNode, () => IFakeNode, number?]>([
      ["another id", () => byId("save"), () => byId("name")],
      ["what is around", () => byId("save"), () => all("i")[0]],
      ["what is outside", () => all("i")[0], () => byId("out")],
      ["a disabled button", () => byId("off"), () => byId("off")],
      ["the same with another button", () => byId("save"), () => byId("save"), 2],
      ["what wasn't replaced", () => byId("out"), () => byId("out")],
    ])("isn't a click on %s", async (_name, press, release, button) => {
      await swapDuring(press, release, button);
      await vi.advanceTimersByTimeAsync(0);
      expect(log).toEqual([]);
    });

    it("isn't a click on what the code removed, or without an id", async () => {
      await openFields();
      page.getElement("section#s").removeAttribute("id");
      const [section] = page.getElements("section");
      const pressed = all("i")[0];
      const prepared = await prepare(section as AnyElement, fillFields(page));
      mouse(pressed, "mousedown");
      prepared.swap();
      await passFrame();
      mouse(all("i")[0], "mouseup");
      const save = byId("save");
      mouse(save, "mousedown");
      page.getElement("button#save").remove();
      mouse(byId("out"), "mouseup");
      mouse(byId("out"), "mouseup");
      await vi.advanceTimersByTimeAsync(0);
      expect(log).toEqual([]);
    });
  });
});
