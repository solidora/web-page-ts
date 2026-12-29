import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createWebPageProvider as createDeterministic,
  type IManualWebPageProvider,
} from "../src/deterministic.ts";
import { createWebPageProvider, type IWebPageProvider } from "../src/index.ts";
import { record } from "./record.ts";
import { recordFocus } from "./record-focus.ts";
import { closeWindow, openWindow } from "./jsdom.ts";

const HTML = [
  '<section id="tasks" class="panel" title="Tasks"><p>Old</p>',
  '<button id="add">Add</button><input id="name"><input type="checkbox" id="done">',
  '<select id="city"><option value="a">A</option><option value="b">B</option>',
  '<option value="c">C</option></select></section><footer id="end"></footer>',
].join("");

const openManual = (): IManualWebPageProvider =>
  createDeterministic()
    .asManual((manual) =>
      manual.withInitialBody((body) =>
        body
          .withElement(
            "section",
            { id: "tasks", classNames: ["panel"], attributes: { title: "Tasks" } },
            (tasks) =>
              tasks
                .withElement("p", { textContent: "Old" })
                .withElement("button", { id: "add", textContent: "Add" })
                .withElement("input", { id: "name" })
                .withElement("checkbox", { id: "done" })
                .withElement("select", { id: "city" }, (city) =>
                  ["a", "b", "c"].reduce(
                    (all, value) => all.withElement("option", { value }),
                    city,
                  ),
                ),
          )
          .withElement("footer", { id: "end" }),
      ),
    )
    .create();

const openNative = (): IWebPageProvider => {
  openWindow(HTML);
  return createWebPageProvider().asNative().create();
};

afterEach(() => {
  closeWindow();
  vi.useRealTimers();
});

/** Fills a new version, with the same ids. */
const fillWith =
  (page: IWebPageProvider, cities: readonly string[] = ["a", "b", "d"]) =>
  (next: { append: ReturnType<IWebPageProvider["createElement"]>["append"] }): void => {
    const add = page.createElement("button");
    add.id = "add";
    const name = page.createElement("input");
    name.id = "name";
    name.value = "from the code";
    const done = page.createElement("checkbox");
    done.id = "done";
    const city = page.createElement("select");
    city.id = "city";
    for (const value of cities) {
      const option = page.createElement("option");
      option.value = value;
      city.append(option);
    }
    next.append(add, name, done, city);
  };

describe.each([
  ["native", openNative],
  ["manual", openManual],
] as const)("a prepared swap of a %s page", (_, open) => {
  it("replaces an element by its new version", async () => {
    const page = open();
    const old = page.getElement("section#tasks");
    let filled: unknown;
    const prepared = await old.prepareSwap((next) => {
      expect([next.kind, next.id, next.title, next.textContent]).toEqual([
        "section",
        "tasks",
        "Tasks",
        "",
      ]);
      expect(next.classList.contains("panel")).toBe(true);
      next.textContent = "New";
      filled = next;
    });
    expect(page.getElement("section#tasks")).toBe(old);
    expect(page.getElements("section")).toEqual([old]);
    const shown = prepared.swap();
    expect(shown).toBe(filled);
    expect(page.getElement("section#tasks")).toBe(shown);
    expect(page.getElements("section")).toEqual([shown]);
    expect(page.body.getElements("body > section#tasks.panel")).toEqual([shown]);
    expect(page.getElements("p")).toEqual([]);
  });

  it("can wait for what it needs", async () => {
    const page = open();
    const prepared = await page.getElement("section#tasks").prepareSwap(async (next) => {
      next.textContent = await Promise.resolve("Loaded");
    });
    expect(prepared.swap().textContent).toBe("Loaded");
  });

  it("only finds the elements of a new version in itself, until it is shown", async () => {
    const page = open();
    const [oldAdd] = page.getElements("button#add");
    let next = page.getElement("section#tasks");
    const prepared = await next.prepareSwap((version) => {
      fillWith(page)(version);
      next = version;
    });
    const [add] = next.getElements("button#add");
    expect(page.getElement("button#add")).toBe(oldAdd);
    expect(page.getElements("button")).toEqual([oldAdd]);
    expect(page.body.getElements('button[id="add"], button.x')).toEqual([oldAdd]);
    expect(add).not.toBe(oldAdd);
    expect([add.id, add.getAttribute("id"), add.getAttribute("ID")]).toEqual(["add", "add", "add"]);
    prepared.swap();
    expect(page.getElement("button#add")).toBe(add);
    expect(page.getElements("button")).toEqual([add]);
  });

  it("can still change the new version before it is shown", async () => {
    const page = open();
    let next = page.getElement("section#tasks");
    const prepared = await next.prepareSwap((version) => {
      fillWith(page)(version);
      next = version;
    });
    const added = page.createElement("p");
    const inside = page.createElement("b");
    inside.id = "end";
    added.append(inside);
    next.append(added);
    added.id = "added";
    const [add] = next.getElements("button");
    add.id = "other";
    const [name] = next.getElements("input");
    name.removeAttribute("id");
    name.setAttribute("NAME", "n");
    expect([added.id, inside.id, add.id, name.id, name.name]).toEqual([
      "added",
      "end",
      "other",
      "",
      "n",
    ]);
    expect(page.getElement("footer#end").kind).toBe("footer");
    expect(() => page.getElement("p#added")).toThrow("no p with the id");
    inside.remove();
    page.body.append(inside);
    inside.id = "moved";
    expect(page.getElement("b#moved")).toBe(inside);
    prepared.swap();
    expect(page.getElement("p#added")).toBe(added);
    expect(page.getElement("button#other")).toBe(add);
    expect(page.getElements("input[id]")).toEqual([]);
    expect(page.getElements('input[name="n"]')).toEqual([name]);
  });

  it("is done once", async () => {
    const page = open();
    const prepared = await page.getElement("section#tasks").prepareSwap(() => {});
    const shown = prepared.swap();
    const error = new Error("This swap was already done, or disposed of");
    expect(() => prepared.swap()).toThrow(error);
    prepared.dispose();
    expect(page.getElements("section")).toEqual([shown]);
  });

  it.each(["dispose", Symbol.dispose] as const)("can be forgotten with %s", async (method) => {
    const page = open();
    const old = page.getElement("section#tasks");
    let next = old;
    const prepared = await old.prepareSwap((version) => {
      next = version;
      fillWith(page)(version);
    });
    prepared[method]();
    prepared.dispose();
    expect(() => prepared.swap()).toThrow("already done, or disposed of");
    expect(page.getElements("section")).toEqual([old]);
    expect([next.id, next.getElements("button#add").length]).toEqual(["tasks", 1]);
    old.remove();
    page.body.append(next);
    expect(page.getElement("section#tasks")).toBe(next);
  });

  it("can follow another one", async () => {
    const page = open();
    const texts: string[] = [];
    for (const text of ["1", "2", "3"]) {
      const prepared = await page.getElement("section#tasks").prepareSwap((next) => {
        next.textContent = text;
      });
      texts.push(prepared.swap().textContent, String(page.getElements("section").length));
    }
    expect(texts).toEqual(["1", "1", "2", "1", "3", "1"]);
  });

  it("needs an element that is on the page", async () => {
    const page = open();
    const old = page.getElement("section#tasks");
    const onPage = new Error("The element to replace is not on the page");
    await expect(page.createElement("p").prepareSwap(() => {})).rejects.toThrow(onPage);
    await expect(old.prepareSwap(() => old.remove())).rejects.toThrow(onPage);
    page.body.append(old);
    const [first, second] = [await old.prepareSwap(() => {}), await old.prepareSwap(() => {})];
    const shown = first.swap();
    const gone = new Error("The element to replace is no longer on the page");
    old.remove();
    expect(() => second.swap()).toThrow(gone);
    expect(() => second.swap()).toThrow("already done, or disposed of");
    const third = await shown.prepareSwap(() => {});
    shown.remove();
    expect(() => third.swap()).toThrow(gone);
    expect(page.getElements("section")).toEqual([]);
  });

  it("still works after the old version moved", async () => {
    const page = open();
    const old = page.getElement("section#tasks");
    const prepared = await old.prepareSwap(fillWith(page));
    page.getElement("footer#end").append(old);
    expect(page.getElements("section")).toEqual([old]);
    const shown = prepared.swap();
    expect(page.getElements("footer > section")).toEqual([shown]);
    expect(page.getElements("section")).toEqual([shown]);
    expect(page.getElement("button#add")).toBe(shown.getElements("button")[0]);
  });

  it("refuses the body, and what isn't a function", async () => {
    const page = open();
    await expect(page.body.prepareSwap(() => {})).rejects.toThrow(
      new TypeError("The body can't be moved or removed"),
    );
    const old = page.getElement("section#tasks");
    await expect(old.prepareSwap("next" as never)).rejects.toThrow(
      new TypeError('What prepares the new version must be a function, not "next"'),
    );
    const error = new Error("no network");
    await expect(old.prepareSwap(() => Promise.reject(error))).rejects.toBe(error);
    expect(page.getElements("section")).toEqual([old]);
  });
});

describe("the user of a manual page, across a swap", () => {
  const logOf = (page: IManualWebPageProvider): string[] => {
    const log: string[] = [];
    record(log, page);
    return log;
  };

  it("keeps the focus and what they typed, checked and chose", async () => {
    const page = openManual();
    const prepared = await page.getElement("section#tasks").prepareSwap(fillWith(page));
    page.getElement("select#city").user.selectOption("b");
    page.getElement("checkbox#done").user.click();
    const old = page.getElement("input#name");
    old.user.type("Ada");
    const log = logOf(page);
    recordFocus(log, old);
    const shown = prepared.swap();
    const [name] = shown.getElements("input");
    recordFocus(log, name, page.getElement("button#add"));
    expect(log).toEqual([]);
    expect(name.value).toBe("Ada");
    expect(page.getElement("checkbox#done").checked).toBe(true);
    expect(page.getElement("select#city").value).toBe("b");
    page.user.press("A");
    page.getElement("button#add").focus();
    expect(log).toEqual([
      "keydown:name[a]",
      "keyup:name[a]",
      "change:name=Ada",
      "blur:name",
      "focus:add",
    ]);
  });

  it("keeps them again in the next versions", async () => {
    const page = openManual();
    page.getElement("input#name").user.type("Ada");
    for (let index = 0; index < 2; index++) {
      (await page.getElement("section#tasks").prepareSwap(fillWith(page))).swap();
    }
    expect(page.getElement("input#name").value).toBe("Ada");
  });

  it("finds the new values where they did nothing, or can't choose the same", async () => {
    const page = openManual();
    page.getElement("select#city").user.selectOption("c");
    (await page.getElement("section#tasks").prepareSwap(fillWith(page))).swap();
    expect(page.getElement("input#name").value).toBe("from the code");
    expect(page.getElement("checkbox#done").checked).toBe(false);
    expect(page.getElement("select#city").value).toBe("a");
  });

  it("loses the focus with an element that is gone, or is something else", async () => {
    const page = openManual();
    const old = page.getElement("input#name");
    old.user.type("Ada");
    const prepared = await page.getElement("section#tasks").prepareSwap((next) => {
      const name = page.createElement("input[type='search']");
      name.id = "name";
      next.append(name);
    });
    prepared.swap();
    expect(page.getElement("input#name").value).toBe("");
    const log = logOf(page);
    page.user.press("A");
    expect(log).toEqual(["keydown:body[a]", "keyup:body[a]"]);
  });

  it("clicks once on what has the same id", async () => {
    const page = openManual();
    const prepared = await page.getElement("section#tasks").prepareSwap(fillWith(page));
    const log = logOf(page);
    page.getElement("button#add").user.pointerDown();
    prepared.swap();
    page.user.pointerMove();
    page.user.pointerUp();
    expect(log).toEqual(["pointerdown:add", "pointermove:add", "pointerup:add", "click:add"]);
  });

  it("doesn't click on something else", async () => {
    const page = openManual();
    const start = async (): Promise<string[]> => {
      const prepared = await page.getElement("section#tasks").prepareSwap(fillWith(page));
      page.getElement("button#add").user.pointerDown();
      const log = logOf(page);
      prepared.swap();
      return log;
    };
    const first = await start();
    page.getElement("input#name").user.pointerUp();
    expect(first).toEqual(["pointerup:name"]);
    const second = await start();
    page.getElement("footer#end").user.pointerUp();
    expect(second).toEqual(["pointerup:end"]);
  });

  it("doesn't click on what has no id", async () => {
    const page = openManual();
    const old = page.getElement("section#tasks");
    old.removeAttribute("id");
    const prepared = await old.prepareSwap(() => {});
    old.getElements("p")[0].user.pointerDown();
    const log = logOf(page);
    prepared.swap();
    page.user.pointerUp();
    expect(log).toEqual(["pointerup:section"]);
  });

  it("can swap in a listener", async () => {
    const page = openManual();
    const prepared = await page.getElement("section#tasks").prepareSwap(fillWith(page));
    const log = logOf(page);
    page.getElement("button#add").onClick(() => prepared.swap());
    page.getElement("button#add").user.click();
    page.getElement("button#add").user.click();
    expect(log).toEqual([
      "pointerdown:add",
      "pointerup:add",
      "click:add",
      "pointerdown:add",
      "pointerup:add",
      "click:add",
    ]);
  });
});
