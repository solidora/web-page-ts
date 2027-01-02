import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import { createWebPageProvider, type IElement, type IWebPageProvider } from "../src/index.ts";
import { BOTH_MODES } from "./both-modes.ts";
import { closeWindow } from "./jsdom.ts";
import { attributeOf } from "./raw.ts";

/** The ids, kinds and texts of what `element` directly contains, or of its text without any. */
const show = (element: Pick<IElement, "content">): string =>
  element.content
    .getAll()
    .map(({ id, kind }) => id || kind)
    .join(" ");

afterAll(closeWindow);

describe.each(BOTH_MODES)("the content of an element of a %s page", (_, open) => {
  const openList = (): IWebPageProvider =>
    open([
      {
        kind: "ul",
        attributes: { id: "items" },
        content: [
          "All",
          { kind: "li", attributes: { id: "a" } },
          "and",
          { kind: "li", attributes: { id: "b" } },
        ],
      },
    ]);

  it("is there at first, with its listeners and nothing else", () => {
    const onFocused = vi.fn();
    const page = open([
      "Hello ",
      {
        kind: "p",
        content: [
          "you",
          { kind: "input", attributes: { id: "name" }, on: [{ event: "focused", do: onFocused }] },
        ],
      },
      undefined,
    ]);
    expect(page.body.content.text).toBe("Hello you");
    page.get("input#name").focus();
    expect(onFocused).toHaveBeenCalledOnce();
    expect(onFocused.mock.calls[0][0].listenedElement).toBe(page.get("input#name"));
  });

  describe("one new element", () => {
    it("is added with its attributes and what is in it", () => {
      const page = openList();
      const items = page.get("ul#items");
      const onClick = vi.fn();
      const added = items.content.add("li", { id: "c", "data-task": 3, title: undefined }, (li) =>
        li
          .withAttribute("hidden")
          .withAttribute("data-new")
          .withAttribute("class", "task")
          .with("label", (label) => label.with("checkbox", { checked: true }).withText("Bread"))
          .with([{ kind: "b", content: ["x"] }, undefined, "y"])
          .on({ event: "click", do: onClick }),
      );
      expect(added).toBe(page.get("li#c"));
      expect(show(items)).toBe("a b c");
      expect(show(added)).toBe("label b");
      expect(added.content.text).toBe("Breadxy");
      expect(added.attributes.getAll()).toEqual({ "data-task": "3", "data-new": "" });
      expect(attributeOf(added, "title")).toBeUndefined();
      expect([added.hidden, added.classes.getAll()]).toEqual([true, ["task"]]);
      expect(added.getAll("checkbox")[0].checked).toBe(true);
      expect(onClick).not.toHaveBeenCalled();
    });

    it("needs neither attributes nor a function", () => {
      const { content } = openList().get("ul#items");
      expect(content.add("li").kind).toBe("li");
      expect(content.add("li", (li) => li.withText("x")).content.text).toBe("x");
      expect(content.add("li", { id: "c" }).id).toBe("c");
    });

    it("has what its function says rather than its attributes", () => {
      const page = openList();
      const li = page.create("li", { title: "a", id: "x" }, (one) =>
        one.withAttribute("title", "b"),
      );
      expect([li.title, li.id, li.closest("ul")]).toEqual(["b", "x", undefined]);
      const attributes = { title: "a" };
      page.create("li", attributes, (one) => one.withAttribute("title", "b"));
      expect(attributes).toEqual({ title: "a" });
    });

    it("has the attributes of its kind, as its properties read them", () => {
      const page = open();
      const number = page.create("input[type='number']", { min: 1, step: "any", value: 3 });
      expect([number.type, number.min, number.step, number.value]).toEqual(["number", 1, "any", 3]);
      const link = page.create("a", { href: "/", rel: "noopener noreferrer", tabindex: 0 });
      expect([link.href, link.rel, link.tabIndex]).toEqual(["/", "noopener noreferrer", 0]);
      const cell = page.create("td", { colspan: 2, "aria-expanded": false, role: "cell" });
      expect([cell.colSpan, cell.aria.expanded, cell.aria.role]).toEqual([2, false, "cell"]);
      const styled = page.create("p", { style: "color: red" });
      expect(styled.style.get("color")).toBe("red");
    });

    it("has the option that its value says", () => {
      const page = open();
      const options = ["a", "b"].map(
        (value) => ({ kind: "option", attributes: { value } }) as const,
      );
      const list = page.create({ kind: "select", attributes: { value: "b" }, content: options });
      expect(list.value).toBe("b");
      expect(() => page.create("select", { value: "x" })).toThrow(
        new TypeError('This select has no option "x"'),
      );
      expect(page.create("textarea", { value: "x\ny" }).value).toBe("x\ny");
    });
  });

  describe("a list", () => {
    it("declares elements, at every level", () => {
      const page = openList();
      const items = page.get("ul#items");
      const onClick = vi.fn();
      const nothing: unknown = items.content.add([
        {
          kind: "li",
          attributes: { id: "c" },
          content: ["x", { kind: "button", on: [{ event: "click", do: onClick }] }],
        },
        undefined,
        "end",
        { kind: "li", on: undefined },
        { kind: "li", on: [undefined] },
      ]);
      expect(nothing).toBeUndefined();
      expect(show(items)).toBe("a b c li li");
      expect(items.content.text).toBe("Allandxend");
      expect(show(page.get("li#c"))).toBe("button");
    });

    it("moves the elements that exist", () => {
      const page = openList();
      const [items, a] = [page.get("ul#items"), page.get("li#a")];
      items.content.add([a]);
      expect(show(items)).toBe("b a");
      const list = page.create({
        kind: "ol",
        content: [a, { kind: "li", content: [page.get("li#b")] }],
      });
      expect([show(items), show(list)]).toEqual(["", "a li"]);
      expect(a.closest("ol")).toBe(list);
      items.content.add([a, a]);
      expect(show(items)).toBe("a");
    });

    it("changes nothing when something in it is wrong", () => {
      const page = openList();
      const [items, a] = [page.get("ul#items"), page.get("li#a")];
      const wrong = { kind: "li", content: [{ kind: "lii" }] } as never;
      expect(() => items.content.add([a, { kind: "li" }, wrong])).toThrow(
        new TypeError('There is no kind of element "lii"'),
      );
      expect(() => items.content.replaceWith([wrong])).toThrow(TypeError);
      expect(() => a.addSiblingAt("next", [wrong])).toThrow(TypeError);
      expect(show(items)).toBe("a b");
    });

    it.each<[string, unknown]>([
      ['The kind "li" has no attribute "hrf"', { kind: "li", attributes: { hrf: "x" } }],
      [
        "The attributes of an element must be an object, not null",
        { kind: "li", attributes: null },
      ],
      ['The kind "input" has no content', { kind: "input", content: ["x"] }],
      ["do must be a function, not 1", { kind: "li", on: [{ event: "click", do: 1 }] }],
      [
        'The entry on must be a list, e.g. [{ event: "click", do: open }], not 1',
        { kind: "li", on: 1 },
      ],
      ["What to listen to must be an object, not 1", { kind: "li", on: [1] }],
      [
        'The kind "li" has no event "openChanged"',
        { kind: "li", on: [{ event: "openChanged", do: () => {} }] },
      ],
      [
        'A declared element has a kind, attributes, content and on, but no "onclick"',
        { kind: "li", onclick: () => {} },
      ],
      ["A page has only one body", { kind: "body" }],
      ["A content must be an element, a text or undefined, not 1", 1],
    ])("refuses what is wrong: %s", (message, item) => {
      const page = open();
      expect(() => page.body.content.add([item as never])).toThrow(new TypeError(message));
    });
  });

  it("is empty for some kinds", () => {
    const page = open();
    const error = new TypeError('The kind "br" has no content');
    const { content } = page.create("br") as unknown as IElement;
    expect(() => content.add("b")).toThrow(error);
    expect(() => content.addText("x")).toThrow(error);
    expect(() => content.replaceWith(["x"])).toThrow(error);
    expect(() =>
      page.create("br", (br) => (br as never as { withText(text: string): void }).withText("x")),
    ).toThrow(error);
  });

  it("is added at a place", () => {
    const page = openList();
    const items = page.get("ul#items");
    const { content } = items;
    expect(content.addAt("start", "li", { id: "first" }).id).toBe("first");
    expect(content.text).toBe("Alland");
    content.addAt("end", "li", { id: "last" });
    content.addAt(1, [{ kind: "li", attributes: { id: "one" } }, "x"]);
    expect(show(items)).toBe("first one a b last");
    content.addAt(5, "li", { id: "six" });
    expect(show(items)).toBe("first one a b last six");
    // The index is the one that it then has.
    content.addAt(2, [page.get("li#first")]);
    expect(show(items)).toBe("one a first b last six");
    content.addAt("start", [page.get("li#six")]);
    expect(show(items)).toBe("six one a first b last");
  });

  it("goes in a new element at the same place", () => {
    const page = openList();
    const [items, a, b] = [page.get("ul#items"), page.get("li#a"), page.get("li#b")];
    items.content.addAt(0, [{ kind: "li", attributes: { id: "box" }, content: [a] }]);
    expect([show(items), show(page.get("li#box"))]).toEqual(["box b", "a"]);
    b.addSiblingAt("previous", [{ kind: "li", attributes: { id: "other" }, content: [b] }]);
    expect([show(items), show(page.get("li#other"))]).toEqual(["box other", "b"]);
    page.get("li#box").addSiblingAt("next", [page.get("li#other"), page.get("li#box")]);
    expect(show(items)).toBe("other box");
  });

  it("refuses a wrong place", () => {
    const page = openList();
    const { content } = page.get("ul#items");
    const a = page.get("li#a");
    for (const index of [3, -1, 0.5]) {
      const error = new RangeError(`The index must be a whole number from 0 to 2, not ${index}`);
      expect(() => content.addAt(index, "li")).toThrow(error);
      expect(() => a.addSiblingAt(index, "li")).toThrow(error);
    }
    expect(() => content.addAt(2, [a])).toThrow(RangeError);
    const error = 'The place must be a name such as "start" or "end", or an index, not ';
    expect(() => content.addAt("next" as "end", "li")).toThrow(new TypeError(`${error}"next"`));
    expect(() => a.addSiblingAt("before" as "next", "li")).toThrow(
      new TypeError(`${error}"before"`),
    );
  });

  it("is added beside an element", () => {
    const page = openList();
    const [items, b] = [page.get("ul#items"), page.get("li#b")];
    expect(b.addSiblingAt("previous", "li", { id: "previous" }).id).toBe("previous");
    b.addSiblingAt("next", [{ kind: "li", attributes: { id: "next" } }, "end"]);
    b.addSiblingAt("start", "li", { id: "first" });
    b.addSiblingAt("end", "li", { id: "last" });
    b.addSiblingAt(1, "li", { id: "one" });
    expect(show(items)).toBe("first one a previous b next last");
    expect(items.content.text).toBe("Allandend");
    b.addSiblingAt("next", [b]);
    b.addSiblingAt("previous", [page.get("li#last")]);
    expect(show(items)).toBe("first one a previous last b next");
  });

  it("is never beside the body, or beside what is in no other element", () => {
    const page = open();
    expect(() => page.body.addSiblingAt("next", "p")).toThrow(
      new TypeError("The body can't have siblings"),
    );
    expect(() => page.create("li").addSiblingAt("next", "li")).toThrow(
      new Error("This li is in no other element: it can't have siblings"),
    );
    const box = page.create("div", (div) => div.with("b"));
    box.content.getAll()[0].addSiblingAt("next", "i");
    expect(show(box)).toBe("b i");
  });

  it("is replaced, cleared, and has texts", () => {
    const page = openList();
    const [items, a] = [page.get("ul#items"), page.get("li#a")];
    items.content.replaceWith(["x", a, undefined, { kind: "li", attributes: { id: "c" } }]);
    expect([show(items), items.content.text]).toEqual(["a c", "x"]);
    items.content.addText("y");
    items.content.addText("");
    expect(items.content.text).toBe("xy");
    items.content.clear();
    expect([show(items), items.content.text, a.closest("ul")]).toEqual(["", "", undefined]);
    expect(() => items.content.addText(1 as never)).toThrow(
      new TypeError("The text must be a string, not 1"),
    );
  });

  it("is found by level", () => {
    const page = open([
      {
        kind: "ul",
        attributes: { id: "items" },
        content: [
          {
            kind: "li",
            attributes: { class: "x" },
            content: [{ kind: "ul", content: [{ kind: "li" }] }],
          },
          { kind: "li" },
        ],
      },
    ]);
    const items = page.get("ul#items");
    const sizes = [undefined, "descendants", "children"].map(
      (level) => items.getAll("li", { level: level as "children" }).length,
    );
    expect(sizes).toEqual([3, 3, 2]);
    expect(items.getAll("li", { level: "children", classes: ["x"] })).toEqual([
      items.getAll("li")[0],
    ]);
    expect(() => items.getAll("li", { level: "child" as "children" })).toThrow(
      new TypeError('The level must be "children" or "descendants", not "child"'),
    );
  });

  it("tells whether a selector finds an element", () => {
    const page = openList();
    const a = page.get("li#a");
    expect([a.matches("li"), a.matches("p, ul#items > li#a"), a.matches("li.x")]).toEqual([
      true,
      true,
      false,
    ]);
    expect(() => a.matches("lii" as "li")).toThrow(TypeError);
  });

  it("keeps the focus only when it stays in place", () => {
    const page = open([
      { kind: "input", attributes: { id: "name" } },
      { kind: "p", attributes: { id: "p" } },
    ]);
    const name = page.get("input#name");
    const onKeyDown = vi.fn();
    name.on({ event: "unfocused", do: onKeyDown });
    name.focus();
    page.body.content.add("p");
    name.unfocus();
    expect(onKeyDown).toHaveBeenCalledOnce();
  });

  describe("the elements that listen", () => {
    it("are given to their function", () => {
      const page = open();
      const log: unknown[] = [];
      const box = page.body.content.add("details", { id: "box" }, (details) =>
        details
          .on({
            event: "openChanged",
            do: ({ listenedElement, open: isOpen }) => log.push([listenedElement.id, isOpen]),
          })
          .on({ event: "focused", do: () => log.push("no") }),
      );
      page.body.content.add([
        {
          kind: "input",
          attributes: { id: "name" },
          on: [{ event: "focused", do: ({ listenedElement }) => log.push(listenedElement.id) }],
        },
      ]);
      page.get("input#name").focus();
      expect(log).toEqual(["name"]);
      expect(box.open).toBe(false);
    });

    it("are checked when they are created", () => {
      const page = open();
      expect(() =>
        page.create("li", (li) => li.on({ event: "click", do: undefined as never })),
      ).toThrow(new TypeError("do must be a function, not undefined"));
      expect(() =>
        page.create({ kind: "li", on: [{ event: "keyDown", key: "S1" as "S", do: () => {} }] }),
      ).toThrow(/^A shortcut must be a key/);
    });
  });
});

describe("a page that is still loading", () => {
  it("has no body yet", () => {
    BOTH_MODES[0][1]();
    const window = globalThis as unknown as { document: { body: { remove(): void } } };
    window.document.body.remove();
    const page = createWebPageProvider().asNative().create();
    const error = new Error(
      "The page has no body yet: load this code as a module, or after the body",
    );
    expect(() => page.body).toThrow(error);
    const builder = createWebPageProvider().asNative((native) => native.withInitialBody([]));
    expect(() => builder.create()).toThrow(error);
  });
});
