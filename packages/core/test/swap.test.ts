import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createWebPageProvider as createDeterministic,
  type IManualWebPageProvider,
} from "../src/deterministic.ts";
import { createWebPageProvider, type IWebPageProvider } from "../src/index.ts";
import { attributeOf, setAttribute } from "./raw.ts";
import type { AnyElement } from "../src/types.ts";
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
          .with("section", { id: "tasks", class: "panel", title: "Tasks" }, (tasks) =>
            tasks
              .with("p", (p) => p.withText("Old"))
              .with("button", { id: "add" }, (one) => one.withText("Add"))
              .with("input", { id: "name" })
              .with("checkbox", { id: "done" })
              .with("select", { id: "city" }, (city) =>
                ["a", "b", "c"].reduce((all, value) => all.with("option", { value }), city),
              ),
          )
          .with("footer", { id: "end" }),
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
  (next: Pick<AnyElement, "content">): void => {
    const add = page.create("button");
    add.id = "add";
    const name = page.create("input");
    name.id = "name";
    name.value = "from the code";
    const done = page.create("checkbox");
    done.id = "done";
    const city = page.create("select");
    city.id = "city";
    for (const value of cities) {
      const option = page.create("option");
      option.value = value;
      city.content.add([option]);
    }
    next.content.add([add, name, done, city]);
  };

describe.each([
  ["native", openNative],
  ["manual", openManual],
] as const)("a prepared swap of a %s page", (_, open) => {
  it("replaces an element by its new version", async () => {
    const page = open();
    const old = page.get("section#tasks");
    let filled: unknown;
    const prepared = await old.prepareSwap((next) => {
      expect([next.kind, next.id, next.title, next.content.text]).toEqual([
        "section",
        "tasks",
        "Tasks",
        "",
      ]);
      expect(next.classes.has("panel")).toBe(true);
      next.content.text = "New";
      filled = next;
    });
    expect(page.get("section#tasks")).toBe(old);
    expect(page.body.getAll("section")).toEqual([old]);
    const shown = prepared.swap();
    expect(shown).toBe(filled);
    expect(page.get("section#tasks")).toBe(shown);
    expect(page.body.getAll("section")).toEqual([shown]);
    expect(page.body.getAll("body > section#tasks.panel")).toEqual([shown]);
    expect(page.body.getAll("p")).toEqual([]);
  });

  it("can wait for what it needs", async () => {
    const page = open();
    const prepared = await page.get("section#tasks").prepareSwap(async (next) => {
      next.content.text = await Promise.resolve("Loaded");
    });
    expect(prepared.swap().content.text).toBe("Loaded");
  });

  it("only finds the elements of a new version in itself, until it is shown", async () => {
    const page = open();
    const [oldAdd] = page.body.getAll("button#add");
    let next = page.get("section#tasks");
    const prepared = await next.prepareSwap((version) => {
      fillWith(page)(version);
      next = version;
    });
    const [add] = next.getAll("button#add");
    expect(page.get("button#add")).toBe(oldAdd);
    expect(page.body.getAll("button")).toEqual([oldAdd]);
    expect(page.body.getAll('button[id="add"], button.x')).toEqual([oldAdd]);
    expect(add).not.toBe(oldAdd);
    expect([add.id, attributeOf(add, "id"), attributeOf(add, "ID")]).toEqual(["add", "add", "add"]);
    prepared.swap();
    expect(page.get("button#add")).toBe(add);
    expect(page.body.getAll("button")).toEqual([add]);
  });

  it("can still change the new version before it is shown", async () => {
    const page = open();
    let next = page.get("section#tasks");
    const prepared = await next.prepareSwap((version) => {
      fillWith(page)(version);
      next = version;
    });
    const added = page.create("p");
    const inside = page.create("b");
    inside.id = "end";
    added.content.add([inside]);
    next.content.add([added]);
    added.id = "added";
    const [add] = next.getAll("button");
    add.id = "other";
    const [name] = next.getAll("input");
    setAttribute(name, "id", undefined);
    setAttribute(name, "NAME", "n");
    expect([added.id, inside.id, add.id, name.id, name.name]).toEqual([
      "added",
      "end",
      "other",
      "",
      "n",
    ]);
    expect(page.get("footer#end").kind).toBe("footer");
    expect(() => page.get("p#added")).toThrow("no p with the id");
    inside.remove();
    page.body.content.add([inside]);
    inside.id = "moved";
    expect(page.get("b#moved")).toBe(inside);
    prepared.swap();
    expect(page.get("p#added")).toBe(added);
    expect(page.get("button#other")).toBe(add);
    expect(page.body.getAll("input[id]")).toEqual([]);
    expect(page.body.getAll('input[name="n"]')).toEqual([name]);
  });

  it("is done once", async () => {
    const page = open();
    const prepared = await page.get("section#tasks").prepareSwap(() => {});
    const shown = prepared.swap();
    const error = new Error("This swap was already done, or disposed of");
    expect(() => prepared.swap()).toThrow(error);
    prepared.dispose();
    expect(page.body.getAll("section")).toEqual([shown]);
  });

  it.each(["dispose", Symbol.dispose] as const)("can be forgotten with %s", async (method) => {
    const page = open();
    const old = page.get("section#tasks");
    let next = old;
    const prepared = await old.prepareSwap((version) => {
      next = version;
      fillWith(page)(version);
    });
    prepared[method]();
    prepared.dispose();
    expect(() => prepared.swap()).toThrow("already done, or disposed of");
    expect(page.body.getAll("section")).toEqual([old]);
    expect([next.id, next.getAll("button#add").length]).toEqual(["tasks", 1]);
    old.remove();
    page.body.content.add([next]);
    expect(page.get("section#tasks")).toBe(next);
  });

  it("can follow another one", async () => {
    const page = open();
    const texts: string[] = [];
    for (const text of ["1", "2", "3"]) {
      const prepared = await page.get("section#tasks").prepareSwap((next) => {
        next.content.text = text;
      });
      texts.push(prepared.swap().content.text, String(page.body.getAll("section").length));
    }
    expect(texts).toEqual(["1", "1", "2", "1", "3", "1"]);
  });

  it("needs an element that is on the page", async () => {
    const page = open();
    const old = page.get("section#tasks");
    const onPage = new Error("The element to replace is not on the page");
    await expect(page.create("p").prepareSwap(() => {})).rejects.toThrow(onPage);
    await expect(old.prepareSwap(() => old.remove())).rejects.toThrow(onPage);
    page.body.content.add([old]);
    const [first, second] = [await old.prepareSwap(() => {}), await old.prepareSwap(() => {})];
    const shown = first.swap();
    const gone = new Error("The element to replace is no longer on the page");
    old.remove();
    expect(() => second.swap()).toThrow(gone);
    expect(() => second.swap()).toThrow("already done, or disposed of");
    const third = await shown.prepareSwap(() => {});
    shown.remove();
    expect(() => third.swap()).toThrow(gone);
    expect(page.body.getAll("section")).toEqual([]);
  });

  it("still works after the old version moved", async () => {
    const page = open();
    const old = page.get("section#tasks");
    const prepared = await old.prepareSwap(fillWith(page));
    page.get("footer#end").content.add([old]);
    expect(page.body.getAll("section")).toEqual([old]);
    const shown = prepared.swap();
    expect(page.body.getAll("footer > section")).toEqual([shown]);
    expect(page.body.getAll("section")).toEqual([shown]);
    expect(page.get("button#add")).toBe(shown.getAll("button")[0]);
  });

  it("refuses the body, and what isn't a function", async () => {
    const page = open();
    await expect(page.body.prepareSwap(() => {})).rejects.toThrow(
      new TypeError("The body can't be moved or removed"),
    );
    const old = page.get("section#tasks");
    await expect(old.prepareSwap("next" as never)).rejects.toThrow(
      new TypeError('What prepares the new version must be a function, not "next"'),
    );
    const error = new Error("no network");
    await expect(old.prepareSwap(() => Promise.reject(error))).rejects.toBe(error);
    expect(page.body.getAll("section")).toEqual([old]);
  });
});

describe("the actor of a manual page, across a swap", () => {
  const logOf = (page: IManualWebPageProvider): string[] => {
    const log: string[] = [];
    record(log, page);
    return log;
  };

  it("keeps the focus and what they typed, checked and chose", async () => {
    const page = openManual();
    const prepared = await page.get("section#tasks").prepareSwap(fillWith(page));
    page.get("select#city").actor.perform({ action: "selectOption", with: "b" });
    page.get("checkbox#done").actor.perform({ action: "click" });
    const old = page.get("input#name");
    old.actor.perform({ action: "type", with: "Ada" });
    const log = logOf(page);
    recordFocus(log, old);
    const shown = prepared.swap();
    const [name] = shown.getAll("input");
    recordFocus(log, name, page.get("button#add"));
    expect(log).toEqual([]);
    expect(name.value).toBe("Ada");
    expect(page.get("checkbox#done").checked).toBe(true);
    expect(page.get("select#city").value).toBe("b");
    page.actor.perform({ action: "press", with: "A" });
    page.get("button#add").focus();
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
    page.get("input#name").actor.perform({ action: "type", with: "Ada" });
    for (let index = 0; index < 2; index++) {
      (await page.get("section#tasks").prepareSwap(fillWith(page))).swap();
    }
    expect(page.get("input#name").value).toBe("Ada");
  });

  it("finds the new values where they did nothing, or can't choose the same", async () => {
    const page = openManual();
    page.get("select#city").actor.perform({ action: "selectOption", with: "c" });
    (await page.get("section#tasks").prepareSwap(fillWith(page))).swap();
    expect(page.get("input#name").value).toBe("from the code");
    expect(page.get("checkbox#done").checked).toBe(false);
    expect(page.get("select#city").value).toBe("a");
  });

  it("loses the focus with an element that is gone, or is something else", async () => {
    const page = openManual();
    const old = page.get("input#name");
    old.actor.perform({ action: "type", with: "Ada" });
    const prepared = await page.get("section#tasks").prepareSwap((next) => {
      const name = page.create("input[type='search']");
      name.id = "name";
      next.content.add([name]);
    });
    prepared.swap();
    expect(page.get("input#name").value).toBe("");
    const log = logOf(page);
    page.actor.perform({ action: "press", with: "A" });
    expect(log).toEqual(["keydown:body[a]", "keyup:body[a]"]);
  });

  it("clicks once on what has the same id", async () => {
    const page = openManual();
    const prepared = await page.get("section#tasks").prepareSwap(fillWith(page));
    const log = logOf(page);
    page.get("button#add").actor.perform({ action: "pointerDown" });
    prepared.swap();
    page.actor.perform({ action: "pointerMove" });
    page.actor.perform({ action: "pointerUp" });
    expect(log).toEqual(["pointerdown:add", "pointermove:add", "pointerup:add", "click:add"]);
  });

  it("doesn't click on something else", async () => {
    const page = openManual();
    const start = async (): Promise<string[]> => {
      const prepared = await page.get("section#tasks").prepareSwap(fillWith(page));
      page.get("button#add").actor.perform({ action: "pointerDown" });
      const log = logOf(page);
      prepared.swap();
      return log;
    };
    const first = await start();
    page.get("input#name").actor.perform({ action: "pointerUp" });
    expect(first).toEqual(["pointerup:name"]);
    const second = await start();
    page.get("footer#end").actor.perform({ action: "pointerUp" });
    expect(second).toEqual(["pointerup:end"]);
  });

  it("doesn't click on what has no id", async () => {
    const page = openManual();
    const old = page.get("section#tasks");
    setAttribute(old, "id", undefined);
    const prepared = await old.prepareSwap(() => {});
    old.getAll("p")[0].actor.perform({ action: "pointerDown" });
    const log = logOf(page);
    prepared.swap();
    page.actor.perform({ action: "pointerUp" });
    expect(log).toEqual(["pointerup:section"]);
  });

  it("can swap in a listener", async () => {
    const page = openManual();
    const prepared = await page.get("section#tasks").prepareSwap(fillWith(page));
    const log = logOf(page);
    page.get("button#add").on({ event: "click", do: () => prepared.swap() });
    page.get("button#add").actor.perform({ action: "click" });
    page.get("button#add").actor.perform({ action: "click" });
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
