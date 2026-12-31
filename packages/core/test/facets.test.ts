import { afterAll, describe, expect, it } from "vite-plus/test";
import type { IElement } from "../src/index.ts";
import { BOTH_MODES } from "./both-modes.ts";
import { closeWindow } from "./jsdom.ts";
import { attributeOf, setAttribute } from "./raw.ts";

afterAll(closeWindow);

describe.each(BOTH_MODES)("what an element of a %s page has", (_, open) => {
  const create = (): IElement => open().create("p");

  it("classes, all of them", () => {
    const { classes } = create();
    expect(classes.getAll()).toEqual([]);
    classes.add("a", "b", "a");
    expect(classes.getAll()).toEqual(["a", "b"]);
    classes.clear();
    expect([classes.getAll(), classes.has("a")]).toEqual([[], false]);
  });

  it("styles, by their name in CSS", () => {
    const p = create();
    const { style } = p;
    expect(p.style).toBe(style);
    style.set({ color: "red", "background-color": undefined, "--my-size": "1px" });
    expect([style.has("color"), style.has("background-color")]).toEqual([true, false]);
    style.set({ margin: "1px 2px", color: "blue !important" });
    expect(style.getAll()).toEqual({
      color: "blue !important",
      "--my-size": "1px",
      margin: "1px 2px",
    });
    expect([style.get("color"), style.getOrNone("width")]).toEqual(["blue !important", undefined]);
    expect(() => style.get("width")).toThrow(new Error('This p has no style "width"'));
    style.remove("color", "width");
    expect(style.getAll()).toEqual({ "--my-size": "1px", margin: "1px 2px" });
    style.clear();
    expect(style.getAll()).toEqual({});
  });

  it("styles that HTML wrote in any way", () => {
    const p = create();
    setAttribute(
      p,
      "style",
      ` COLOR : red;; --A: "x;y" ; background-image: url(a;b) ;color:blue;nothing;width: `,
    );
    expect(p.style.getAll()).toEqual({
      "--A": '"x;y"',
      "background-image": "url(a;b)",
      color: "blue",
    });
  });

  it("refuses wrong styles, without writing the others", () => {
    const { style } = create();
    for (const name of ["Color", "backgroundColor", "", "a:b"]) {
      expect(() => style.set({ color: "red", [name]: "x" })).toThrow(
        new TypeError(
          `The name of a style must be the one of CSS, e.g. "background-color", not ${JSON.stringify(name)}`,
        ),
      );
    }
    for (const value of ["", 1, null]) {
      expect(() => style.set({ color: "red", width: value as string })).toThrow(
        new TypeError(
          `The style width must be a string that isn't empty, not ${JSON.stringify(value)}`,
        ),
      );
    }
    expect(() => style.set(undefined as never)).toThrow(TypeError);
    expect(style.getAll()).toEqual({});
  });

  it("attributes with a dash", () => {
    const p = create();
    const { attributes } = p;
    p.id = "a";
    p.aria.label = "x";
    attributes.set({ "data-a": 1, "data-b": true, "my-c": "x", "data-d": undefined });
    expect(attributes.getAll()).toEqual({ "data-a": "1", "data-b": "true", "my-c": "x" });
    expect([attributes.get("data-a"), attributes.has("data-d")]).toEqual(["1", false]);
    expect(attributes.getOrNone("data-d")).toBeUndefined();
    expect(() => attributes.get("data-d")).toThrow(new Error('This p has no attribute "data-d"'));
    attributes.remove("data-a", "data-d");
    expect(attributes.getAll()).toEqual({ "data-b": "true", "my-c": "x" });
    attributes.clear();
    expect([attributes.getAll(), p.id, p.aria.label]).toEqual([{}, "a", "x"]);
  });

  it("refuses the attributes that aren't one's own", () => {
    const { attributes } = create();
    for (const name of ["title", "aria-label", "Data-a", "data a", ""]) {
      const error = new TypeError(
        `The name of an attribute of yours must be in lower case with a dash, and not start with "aria-", e.g. "data-task", not ${JSON.stringify(name)}`,
      );
      expect(() => attributes.set({ "data-ok": 1, [name]: "x" })).toThrow(error);
      expect(() => attributes.get(name as "data-a")).toThrow(error);
      expect(() => attributes.remove("data-a", name as "data-a")).toThrow(error);
    }
    expect(() => attributes.set({ "data-a": null as never })).toThrow(
      new TypeError("The attribute data-a must be a string, a number or a boolean, not null"),
    );
    expect(attributes.getAll()).toEqual({});
  });

  it("aria, which knows its lists and numbers", () => {
    const { aria } = create();
    expect([aria.labelledBy, aria.level, aria.expanded]).toEqual(["", undefined, false]);
    aria.level = 2;
    aria.expanded = false;
    aria.controls = "a b";
    expect([aria.level, aria.expanded, aria.controls]).toEqual([2, false, "a b"]);
    aria.expanded = undefined;
    aria.level = undefined;
    aria.controls = undefined;
    expect([aria.level, aria.expanded, aria.controls]).toEqual([undefined, false, ""]);
  });

  it("an id and a title that can go away", () => {
    const p = create();
    p.title = "x";
    p.title = undefined;
    expect([p.title, attributeOf(p, "title")]).toEqual(["", undefined]);
  });

  it("the letters of a list as HTML has them", () => {
    const list = open().create("ol", { type: "A" });
    expect([list.type, attributeOf(list, "type")]).toEqual(["A", "A"]);
    list.type = "a";
    expect(list.type).toBe("a");
    setAttribute(list, "type", "x");
    expect(list.type).toBeUndefined();
  });

  it("a popover, whatever HTML says", () => {
    const p = create();
    const read = [undefined, "", "AUTO", "manual", "other"].map((text) => {
      setAttribute(p, "popover", text);
      return p.popover;
    });
    expect(read).toEqual([undefined, "auto", "auto", "manual", "manual"]);
  });

  it("a value that is a number, for an input of numbers", () => {
    const age = open().create("input[type='number']");
    expect(age.value).toBeUndefined();
    age.value = 1.5;
    expect(age.value).toBe(1.5);
    age.value = undefined;
    expect(age.value).toBeUndefined();
    for (const wrong of ["1", Number.NaN, Infinity]) {
      expect(() => (age.value = wrong as number)).toThrow(
        /^The value must be a number or undefined/,
      );
    }
  });
});
