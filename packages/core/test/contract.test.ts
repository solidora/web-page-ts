import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createWebPageProvider as createDeterministic } from "../src/deterministic.ts";
import {
  createWebPageProvider,
  type CreatableElementKind,
  type IElement,
  type InputType,
  type IOptionElement,
  type IWebPageProvider,
} from "../src/index.ts";
import { recordFocus } from "./record-focus.ts";
import { closeWindow, openWindow } from "./jsdom.ts";

const wordsOf = (text: string): readonly string[] => text.trim().split(/\s+/);

/** Written again rather than imported: a role that src would lose has to be missed here. */
const ROLES = wordsOf(`
alert alertdialog application article banner blockquote button caption cell checkbox
code columnheader combobox complementary contentinfo definition deletion dialog
directory document emphasis feed figure form generic grid gridcell group heading img
insertion link list listbox listitem log main mark marquee math menu menubar
menuitem menuitemcheckbox menuitemradio meter navigation none note option paragraph
presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar
search searchbox separator slider spinbutton status strong subscript superscript
switch tab table tablist tabpanel term textbox time timer toolbar tooltip tree
treegrid treeitem doc-abstract doc-acknowledgments doc-afterword doc-appendix
doc-backlink doc-biblioentry doc-bibliography doc-biblioref doc-chapter doc-colophon
doc-conclusion doc-cover doc-credit doc-credits doc-dedication doc-endnote
doc-endnotes doc-epigraph doc-epilogue doc-errata doc-example doc-footnote
doc-foreword doc-glossary doc-glossref doc-index doc-introduction doc-noteref
doc-notice doc-pagebreak doc-pagefooter doc-pageheader doc-pagelist doc-part
doc-preface doc-prologue doc-pullquote doc-qna doc-subtitle doc-tip doc-toc
graphics-document graphics-object graphics-symbol
`);

/** Every field that a browser can fill, written again for the same reason. */
const FIELDS = wordsOf(`
name honorific-prefix given-name additional-name family-name honorific-suffix
nickname username new-password current-password one-time-code organization-title
organization street-address address-line1 address-line2 address-line3 address-level4
address-level3 address-level2 address-level1 country country-name postal-code
cc-name cc-given-name cc-additional-name cc-family-name cc-number cc-exp
cc-exp-month cc-exp-year cc-csc cc-type transaction-currency transaction-amount
language bday bday-day bday-month bday-year sex url photo
`);

const CONTACT_FIELDS = wordsOf(`
tel tel-country-code tel-national tel-area-code tel-local tel-local-prefix
tel-local-suffix tel-extension email impp
`);

const HTML = [
  '<h1 id="title" class="big  blue">Tasks</h1>',
  '<form id="form"><input id="name" value="Ada" disabled><textarea id="notes">a\nb</textarea>',
  '<input type="checkbox" id="done" checked>',
  '<input type="radio" id="red" name="color" value="r" checked>',
  '<input type="radio" id="blue" name="color">',
  '<select id="country"><option value="FR">France</option><option id="be"> Belgium </option></select>',
  '<button id="save">Save</button></form>',
  '<ul id="tasks">All:<li id="one">One</li><li id="two" class="x">Two <b>bold</b></li></ul>',
  '<a id="help" href="/help" tabindex="0">Help</a>',
].join("");

const modes: readonly (readonly [string, () => IWebPageProvider])[] = [
  [
    "native",
    () => {
      openWindow(HTML);
      return createWebPageProvider().asNative().create();
    },
  ],
  [
    "manual",
    () =>
      createDeterministic()
        .asManual((manual) =>
          manual.withInitialBody((body) =>
            body
              .withElement("h1", { id: "title", textContent: "Tasks", classNames: ["big", "blue"] })
              .withElement("form", { id: "form" }, (form) =>
                form
                  .withElement("input", { id: "name", value: "Ada", disabled: true })
                  .withElement("textarea", { id: "notes", textContent: "a\nb" })
                  .withElement("checkbox", { id: "done", checked: true })
                  .withElement("radio", {
                    id: "red",
                    value: "r",
                    checked: true,
                    attributes: { name: "color" },
                  })
                  .withElement("radio", { id: "blue", attributes: { name: "color" } })
                  .withElement("select", { id: "country" }, (country) =>
                    country
                      .withElement("option", { value: "FR", textContent: "France" })
                      .withElement("option", { id: "be", textContent: " Belgium " }),
                  )
                  .withElement("button", { id: "save", textContent: "Save" }),
              )
              .withElement("ul", { id: "tasks", textContent: "All:" }, (tasks) =>
                tasks
                  .withElement("li", { id: "one", textContent: "One" })
                  .withElement("li", { id: "two", textContent: "Two ", classNames: ["x"] }, (two) =>
                    two.withElement("b", { textContent: "bold" }),
                  ),
              )
              .withElement("a", {
                id: "help",
                textContent: "Help",
                attributes: { HREF: "/help", tabindex: "0" },
              }),
          ),
        )
        .create(),
  ],
];

afterAll(closeWindow);

describe.each(modes)("%s page", (_, create) => {
  let page: IWebPageProvider;
  beforeEach(() => {
    page = create();
  });

  describe("finding elements", () => {
    it("finds an element by its id, always the same object", () => {
      const save = page.getElement("button", { id: "save" });
      expect(save.kind).toBe("button");
      expect(save.id).toBe("save");
      expect(page.getElement("button", { id: "save" })).toBe(save);
      expect(page.getElements("button")).toEqual([save]);
    });

    it("says that an element is missing", () => {
      expect(() => page.getElement("button", { id: "nope" })).toThrow(
        'The page has no button with the id "nope"',
      );
    });

    it("refuses another kind", () => {
      expect(() => page.getElement("input", { id: "done" })).toThrow(
        'The element "done" is of the kind "checkbox", not "input"',
      );
    });

    it("refuses what is not a kind or an id", () => {
      expect(() => page.getElement("buton" as "button", { id: "save" })).toThrow(
        new TypeError('There is no kind of element "buton"'),
      );
      expect(() => page.getElements("svg" as "button")).toThrow(TypeError);
      expect(() => page.body.closest("script" as "button")).toThrow(TypeError);
      expect(() => page.getElement("button", { id: "" })).toThrow(
        new TypeError('The id must be a string that isn\'t empty, not ""'),
      );
      expect(() => page.getElement("button", "save" as never)).toThrow(
        new TypeError('What to find must be an object, not "save"'),
      );
      expect(() => page.getElement("button", null as never)).toThrow(
        new TypeError("What to find must be an object, not null"),
      );
    });

    it("lists the elements of a kind in page order", () => {
      const ids = (kind: "input" | "checkbox" | "radio" | "li" | "table"): string[] =>
        page.getElements(kind).map(({ id }) => id);
      expect(ids("input")).toEqual(["name"]);
      expect(ids("checkbox")).toEqual(["done"]);
      expect(ids("radio")).toEqual(["red", "blue"]);
      expect(ids("li")).toEqual(["one", "two"]);
      expect(ids("table")).toEqual([]);
      expect(page.getElements("body")).toEqual([page.body]);
    });

    it("lists only what an element contains", () => {
      expect(page.getElement("ul", { id: "tasks" }).getElements("li")).toHaveLength(2);
      expect(page.getElement("form", { id: "form" }).getElements("li")).toEqual([]);
    });

    it("finds the nearest parent of a kind", () => {
      const [bold] = page.getElements("b");
      expect(bold.closest("b")).toBe(bold);
      expect(bold.closest("li")).toBe(page.getElement("li", { id: "two" }));
      expect(bold.closest("body")).toBe(page.body);
      expect(bold.closest("form")).toBeUndefined();
    });
  });

  describe("the type of an input", () => {
    const addInputs = (): void => {
      const inputs = [
        ["age", "number"],
        ["birth", "date"],
        ["name", undefined],
      ] as const;
      for (const [id, type] of inputs) {
        const input = page.createElement("input");
        input.id = id;
        if (type !== undefined) input.type = type;
        page.body.append(input);
      }
    };

    it("finds an input", () => {
      addInputs();
      const age = page.getElement("input#age[type='number']");
      expect(age).toBe(page.getElement("input#age"));
      expect(page.getElement('input#age[type="number"]')).toBe(age);
      expect(page.getElements("input[type='number']")).toEqual([age]);
      expect(
        page.getElements("input[type='date'], input[type='number']").map(({ id }) => id),
      ).toEqual(["age", "birth"]);
    });

    it("refuses an input of another type", () => {
      addInputs();
      expect(() => page.getElement("input#birth[type='number']")).toThrow(
        new Error('The element "birth" is an input of the type "date", not "number"'),
      );
      expect(() => page.getElement("input#name[type='text']")).toThrow(
        new Error('The element "name" is an input of the type undefined, not "text"'),
      );
      expect(() => page.getElement("input#other[type='text']")).toThrow(
        new Error('The page has no input with the id "other"'),
      );
    });

    it.each([
      "input#age[type='other']",
      "input#age[type^='number']",
      "input#age[name='number']",
      "input#age[type]",
      "input#age[type='number'][type='number']",
      "input#age.a[type='number']",
      "li#age[type='number']",
      "form input#age[type='number']",
      "input[type='number']",
    ])("isn't what getElement(%j) takes", (selector) => {
      expect(() => page.getElement(selector as "input#a")).toThrow(
        new TypeError(
          `getElement() takes one kind and one id, e.g. "input#name", not ${JSON.stringify(selector)}`,
        ),
      );
    });

    it.each(["checkbox", "radio"])("isn't %s, which is a kind", (type) => {
      const error = new TypeError(`Use the kind "${type}", not the attribute type`);
      expect(() => page.getElements(`input[type='${type}']` as "input")).toThrow(error);
      expect(() => page.getElement(`input#a[type="${type}"]` as "input#a")).toThrow(error);
      expect(page.getElements(`input[title='${type}']`)).toEqual([]);
      expect(page.getElements(`input[type*='${type}']`)).toEqual([]);
      expect(page.getElements(`input[type='${type}s'], input[type='a${type}']`)).toEqual([]);
    });

    it("creates an input", () => {
      const age = page.createElement("input[type='number']");
      expect([age.kind, age.type, age.getAttribute("type")]).toEqual(["input", "number", "number"]);
      expect(page.createElement('input[type="date"]').type).toBe("date");
      expect(page.createElement("input").getAttribute("type")).toBeUndefined();
    });

    it.each([
      "input[type='other']",
      "input[type='checkbox']",
      "input[type='number\"]",
      "input[type='number'] ",
      "li, input[type='number']",
      "button[type='reset']",
    ])("isn't what createElement(%j) takes", (kind) => {
      expect(() => page.createElement(kind as "input")).toThrow(
        new TypeError(`There is no kind of element ${JSON.stringify(kind)}`),
      );
    });
  });

  describe("finding elements with a selector", () => {
    const idsOf = (elements: readonly { readonly id: string }[]): string[] =>
      elements.map(({ id }) => id);

    /** `<div class="a"><div class="b"><p id="deep" class="c d"></p></div></div>`, on the page. */
    const appendNested = (): void => {
      const [outer, inner, deep] = [
        page.createElement("div"),
        page.createElement("div"),
        page.createElement("p"),
      ];
      outer.classList.add("a");
      inner.classList.add("b");
      deep.classList.add("c", "d");
      deep.id = "deep";
      inner.append(deep);
      outer.append(inner);
      page.body.append(outer);
    };

    it("finds one element by its kind and its id", () => {
      expect(page.getElement("button#save")).toBe(page.getElement("button", { id: "save" }));
      expect(page.getElement("checkbox#done").checked).toBe(true);
      expect(() => page.getElement("button#nope")).toThrow(
        'The page has no button with the id "nope"',
      );
      expect(() => page.getElement("input#done")).toThrow(
        'The element "done" is of the kind "checkbox", not "input"',
      );
    });

    it.each([
      "button",
      "li.x",
      "li#two.x",
      "ul#tasks li#two",
      "ul#tasks > li#two",
      "li#two[title]",
      "li#two:not(.y)",
      "li#one, li#two",
    ])("refuses %j for one element", (selector) => {
      expect(() => page.getElement(selector as "li#two")).toThrow(
        new TypeError(
          `getElement() takes one kind and one id, e.g. "input#name", not "${selector}"`,
        ),
      );
    });

    it("lists by id and by classes", () => {
      expect(idsOf(page.getElements("li#two"))).toEqual(["two"]);
      expect(idsOf(page.getElements("li.x"))).toEqual(["two"]);
      expect(idsOf(page.getElements("li#two.x"))).toEqual(["two"]);
      expect(page.getElements("li#one.x")).toEqual([]);
      expect(page.getElements("ul#two")).toEqual([]);
      expect(idsOf(page.getElements("h1.blue.big"))).toEqual(["title"]);
      expect(page.getElements("h1.blue.small")).toEqual([]);
    });

    it("follows the classes and the ids", () => {
      const one = page.getElement("li#one");
      one.classList.add("x");
      expect(idsOf(page.getElements("li.x"))).toEqual(["one", "two"]);
      one.id = "first";
      expect(page.getElement("li#first")).toBe(one);
      one.classList.remove("x");
      expect(idsOf(page.getElements("li.x"))).toEqual(["two"]);
    });

    it("lists what is inside, or directly inside", () => {
      expect(page.getElements("ul#tasks b")).toHaveLength(1);
      expect(page.getElements("ul#tasks > b")).toEqual([]);
      expect(page.getElements("ul#tasks > li.x > b")).toHaveLength(1);
      expect(page.getElements("form b")).toEqual([]);
      expect(idsOf(page.getElements("body > ul li"))).toEqual(["one", "two"]);
      expect(idsOf(page.getElements("form > radio"))).toEqual(["red", "blue"]);
      expect(page.getElements("li li")).toEqual([]);
    });

    it("lists by attribute", () => {
      expect(idsOf(page.getElements("a[href]"))).toEqual(["help"]);
      expect(idsOf(page.getElements('a[href="/help"][tabindex="0"]'))).toEqual(["help"]);
      expect(idsOf(page.getElements('a[HREF="/help"]'))).toEqual(["help"]);
      expect(page.getElements("a[title]")).toEqual([]);
      expect(page.getElements('a[href="/HELP"]')).toEqual([]);
      expect(page.getElements('a[href="/help"][tabindex="1"]')).toEqual([]);
      expect(page.getElements('a[title=""]')).toEqual([]);
      page.getElement("a#help").setAttribute("title", "");
      expect(idsOf(page.getElements('a#help[title=""]'))).toEqual(["help"]);
      expect(idsOf(page.getElements('radio[name="color"]'))).toEqual(["red", "blue"]);
      expect(idsOf(page.getElements('ul#tasks > li.x[id="two"]'))).toEqual(["two"]);
    });

    it("lists by a part of the value of an attribute", () => {
      expect(idsOf(page.getElements('a[href^="/he"]'))).toEqual(["help"]);
      expect(idsOf(page.getElements('a[href$="lp"]'))).toEqual(["help"]);
      expect(idsOf(page.getElements('a[href*="el"][href^="/help"][href$="/help"]'))).toEqual([
        "help",
      ]);
      expect(page.getElements('a[href^="el"]')).toEqual([]);
      expect(page.getElements('a[href$="el"]')).toEqual([]);
      expect(page.getElements('a[href*="le"]')).toEqual([]);
      expect(page.getElements('a[title*="el"]')).toEqual([]);
    });

    it.each(["^", "$", "*"] as const)("finds nothing for an empty part with %s=", (operator) => {
      page.getElement("a#help").setAttribute("title", "");
      expect(page.getElements(`a[href${operator}=""]`)).toEqual([]);
      expect(page.getElements(`a[title${operator}=""]`)).toEqual([]);
    });

    it.each(["a b", "a > b, c", "][x]", "#a.b", "it's", "é", "="])(
      "accepts the value %j of an attribute",
      (value) => {
        const [one, two] = page.getElements("li");
        one.setAttribute("title", value);
        two.setAttribute("title", `${value}!`);
        expect(page.getElements(`li[title="${value}"]`)).toEqual([one]);
        expect(page.getElements(`b, ul li[title="${value}"][id]`)).toEqual([
          one,
          ...page.getElements("b"),
        ]);
      },
    );

    it("lists what doesn't have a class or an attribute", () => {
      expect(idsOf(page.getElements("li:not(.x)"))).toEqual(["one"]);
      expect(idsOf(page.getElements("li:not(.y)"))).toEqual(["one", "two"]);
      expect(idsOf(page.getElements("li.x:not(.y):not([title])"))).toEqual(["two"]);
      expect(page.getElements("li:not(.y):not(.x):not([id])")).toEqual([]);
      expect(page.getElements("li:not(.x):not([id])")).toEqual([]);
      expect(idsOf(page.getElements('li[id]:not([id="two"])'))).toEqual(["one"]);
      expect(idsOf(page.getElements('li:not([id^="o"])'))).toEqual(["two"]);
      expect(idsOf(page.getElements('li:not([title=")"])'))).toEqual(["one", "two"]);
      expect(page.getElements("ul:not(.x) > li")).toHaveLength(2);
      expect(page.getElements("ul:not([id]) > li")).toEqual([]);
      expect(idsOf(page.getElements("h1:not(.big), li:not(.x)"))).toEqual(["one"]);
    });

    it("lists what several selectors find, once and in page order", () => {
      expect(idsOf(page.getElements("li, h1, textarea"))).toEqual(["title", "notes", "one", "two"]);
      expect(idsOf(page.getElements("li#two, li#one, li.x"))).toEqual(["one", "two"]);
      expect(idsOf(page.getElements("radio, input, checkbox"))).toEqual([
        "name",
        "done",
        "red",
        "blue",
      ]);
      expect(idsOf(page.getElements("form > button, ul > button, ul > li.x"))).toEqual([
        "save",
        "two",
      ]);
      expect(page.getElements("body, table")).toEqual([page.body]);
      expect(idsOf(page.getElement("ul#tasks").getElements("ul, li, h1"))).toEqual(["one", "two"]);
    });

    it("tries every parent", () => {
      appendNested();
      expect(idsOf(page.getElements("div.a p.c"))).toEqual(["deep"]);
      expect(idsOf(page.getElements("div.a > div p.d.c"))).toEqual(["deep"]);
      expect(idsOf(page.getElements("div div > p"))).toEqual(["deep"]);
      expect(page.getElements("div.a > p")).toEqual([]);
      expect(page.getElements("div.b div p")).toEqual([]);
      expect(page.getElements("div div div p")).toEqual([]);
    });

    it("lists only what an element contains, whose parents count too", () => {
      const tasks = page.getElement("ul#tasks");
      expect(idsOf(tasks.getElements("li.x"))).toEqual(["two"]);
      expect(idsOf(tasks.getElements("body > ul > li"))).toEqual(["one", "two"]);
      expect(tasks.getElements("ul#tasks")).toEqual([]);
      expect(page.getElement("form#form").getElements("li.x")).toEqual([]);
    });

    it.each(["é", "a_b", "-a", "--a", "_", "a-1", "日本"])("accepts the name %j", (name) => {
      const div = page.createElement("div");
      div.id = name;
      div.classList.add(name);
      page.body.append(div);
      expect(page.getElement(`div#${name}`)).toBe(div);
      expect(page.getElements(`div.${name}`)).toEqual([div]);
      expect(page.getElements(`div#${name}.${name}`)).toEqual([div]);
    });

    it.each([
      "",
      " ",
      "*",
      "#one",
      ".x",
      "LI",
      "li#",
      "li.",
      "li..x",
      "li#one#two",
      "li.x#two",
      "li#1",
      "li.-1",
      "li.-",
      "li#-.x",
      "li.- b",
      "li ",
      " li",
      "ul  li",
      "ul\tli",
      "ul>li",
      "ul > > li",
      "ul >",
      "> li",
      "li,b",
      "li , b",
      "li,  b",
      "li, ",
      ", li",
      "li, , b",
      "li, > b",
      "li + li",
      "li ~ li",
      "li:hover",
      ":not(.x)",
      "li:not()",
      "li:not(x)",
      "li:not(.x",
      "li:not(.x.y)",
      "li:not(.x, .y)",
      "li:not( .x )",
      "li:not(#two)",
      "li:not(b)",
      "li:not(:not(.x))",
      "li:not([id][title])",
      "li:not(.x).y",
      "li:not(.x)[id]",
      "li:is(.x)",
      "li:has(b)",
      "li:NOT(.x)",
      "[id]",
      "li[]",
      "li[id",
      "li[ id ]",
      "li[id] [id]",
      "li[id]#one",
      "li[id].x",
      "li[id]b",
      "li[1]",
      "li[-]",
      "li[id=one]",
      "li[id='one\"]",
      "li[id='o\\\\ne']",
      "li[id=]",
      'li[id="one"',
      'li[id="one]',
      'li[id="o"ne"]',
      'li[id="one" i]',
      'li[id~="one"]',
      'li[id|="one"]',
      'li[id^ ="one"]',
      'li[id^$="one"]',
      'li[^="one"]',
      "li[id^]",
      "li[id^=]",
      'li[id="o\\\\ne"]',
      'li[id="o\\ne"]',
      'li[="one"]',
      "li#a/b",
      "li#a\u0001",
      "li#a\u007f",
      "li#a@b",
      "li#a\\.b",
      "li#a`b",
      "li#a{b",
      "li\n",
      undefined,
      1,
    ])("refuses the selector %j", (selector) => {
      const value = typeof selector === "string" ? JSON.stringify(selector) : String(selector);
      const error = new TypeError(
        `A selector must be made of kinds, ids, classes and attributes, e.g. "ul#tasks > li.done", not ${value}`,
      );
      expect(() => page.getElements(selector as "li")).toThrow(error);
      expect(() => page.getElement(selector as "li#one")).toThrow(error);
    });

    it("lists by classes, even those that a selector can't have", () => {
      const two = page.getElement("li#two");
      two.classList.add("md:flex", "w-1/2");
      expect(page.getElements("li", { classNames: ["md:flex"] })).toEqual([two]);
      expect(page.getElements("li", { classNames: ["w-1/2", "x"] })).toEqual([two]);
      expect(page.getElements("li", { classNames: ["x", "y"] })).toEqual([]);
      expect(page.getElements("ul", { classNames: ["x"] })).toEqual([]);
      expect(idsOf(page.getElements("li", { classNames: [] }))).toEqual(["one", "two"]);
    });

    it("lists by attributes, with a value or any", () => {
      const [one, two] = page.getElements("li");
      one.setAttribute("title", 'Say "hi"\\\n');
      two.setAttribute("title", "");
      two.setAttribute("lang", "true");
      expect(page.getElements("li", { attributes: { title: 'Say "hi"\\\n' } })).toEqual([one]);
      expect(page.getElements("li", { attributes: { title: true } })).toEqual([one, two]);
      expect(page.getElements("li", { attributes: { TITLE: "" } })).toEqual([two]);
      expect(page.getElements("li", { attributes: { title: true, lang: "true" } })).toEqual([two]);
      expect(page.getElements("li", { attributes: { title: true, lang: "fr" } })).toEqual([]);
      expect(page.getElements("li", { attributes: { dir: true } })).toEqual([]);
      expect(page.getElements("checkbox", { attributes: { checked: true } })).toHaveLength(1);
    });

    it("lists by classes and attributes, inside of an element", () => {
      const filter = { classNames: ["x"], attributes: { id: "two" } };
      expect(idsOf(page.getElement("ul#tasks").getElements("li", filter))).toEqual(["two"]);
      expect(page.getElement("form#form").getElements("li", filter)).toEqual([]);
      expect(idsOf(page.getElements("li", {}))).toEqual(["one", "two"]);
      expect(idsOf(page.getElements("li", undefined))).toEqual(["one", "two"]);
    });

    it("refuses a wrong filter", () => {
      const refuse = (filter: unknown, message: string): void =>
        expect(() => page.getElements("li", filter as object)).toThrow(new TypeError(message));
      refuse(null, "The filter must be an object, not null");
      refuse({ classNames: ["a b"] }, 'A class must be a string without spaces, not "a b"');
      refuse({ attributes: { title: false } }, "The attribute title must be a string, not false");
      refuse(
        { attributes: { "": true } },
        'The name of an attribute must be a string that isn\'t empty, not ""',
      );
      expect(() => page.getElements("li.x" as "li", {})).toThrow(
        new TypeError('There is no kind of element "li.x"'),
      );
    });

    it("refuses an unknown kind in any part", () => {
      const error = new TypeError('There is no kind of element "lli"');
      expect(() => page.getElements("ul lli.x" as "li")).toThrow(error);
      expect(() => page.getElements("lli > b" as "li")).toThrow(error);
      expect(() => page.getElements("li, lli" as "li")).toThrow(error);
      expect(() => page.getElement("lli#one" as "li#one")).toThrow(error);
    });
  });

  describe("reading and changing elements", () => {
    it("reads and replaces the text", () => {
      const tasks = page.getElement("ul", { id: "tasks" });
      const one = page.getElement("li", { id: "one" });
      expect(tasks.textContent).toBe("All:OneTwo bold");
      tasks.textContent = "None";
      expect(tasks.textContent).toBe("None");
      expect(tasks.getElements("li")).toEqual([]);
      expect(one.closest("ul")).toBeUndefined();
      tasks.textContent = "";
      expect(tasks.textContent).toBe("");
    });

    it("changes the id", () => {
      const save = page.getElement("button", { id: "save" });
      save.id = "send";
      expect(page.getElement("button", { id: "send" })).toBe(save);
      expect(() => page.getElement("button", { id: "save" })).toThrow(/^The page has no button/);
      expect(page.getElements("b")[0].id).toBe("");
    });

    it("reads and changes attributes, whatever the case of their name", () => {
      const help = page.getElement("a", { id: "help" });
      expect(help.getAttribute("HREF")).toBe("/help");
      expect(help.getAttribute("title")).toBeUndefined();
      help.setAttribute("Title", "Help me");
      expect(help.getAttribute("title")).toBe("Help me");
      help.removeAttribute("TITLE");
      expect(help.getAttribute("title")).toBeUndefined();
    });

    it("keeps the kind of an input", () => {
      const name = page.getElement("input", { id: "name" });
      const done = page.getElement("checkbox", { id: "done" });
      name.setAttribute("type", "email");
      expect(name.getAttribute("type")).toBe("email");
      name.removeAttribute("type");
      done.setAttribute("TYPE", "CheckBox");
      const error = new TypeError("The type of this checkbox can't change: create another element");
      expect(() => done.setAttribute("Type", "text")).toThrow(error);
      expect(() => done.removeAttribute("type")).toThrow(error);
      expect(() => name.setAttribute("type", "radio")).toThrow(TypeError);
      page.getElement("button", { id: "save" }).setAttribute("type", "radio");
      expect(page.getElement("checkbox", { id: "done" })).toBe(done);
    });

    it("reads and changes classes", () => {
      const { classList } = page.getElement("h1", { id: "title" });
      expect(classList.contains("blue")).toBe(true);
      expect(classList.contains("")).toBe(false);
      classList.add("new", "big");
      classList.remove("blue", "none");
      const title = page.getElement("h1", { id: "title" });
      expect(title.getAttribute("class")).toBe("big new");
      expect(classList.toggle("new")).toBe(false);
      expect(classList.toggle("new")).toBe(true);
      expect(classList.toggle("new", true)).toBe(true);
      expect(classList.toggle("other", false)).toBe(false);
      expect(title.getAttribute("class")).toBe("big new");
      classList.remove("big", "new");
      expect(title.getAttribute("class")).toBe("");
    });

    it("doesn't add an empty class attribute, and refuses a class with a space", () => {
      const save = page.getElement("button", { id: "save" });
      save.classList.remove("none");
      expect(save.getAttribute("class")).toBeUndefined();
      expect(() => save.classList.add("ok", "a b")).toThrow(
        new TypeError('A class must be a string without spaces, not "a b"'),
      );
      expect(() => save.classList.toggle("")).toThrow(TypeError);
      expect(() => save.classList.add(1 as never)).toThrow(TypeError);
      expect(save.getAttribute("class")).toBeUndefined();
      save.classList.add("ok");
      expect(save.getAttribute("class")).toBe("ok");
    });

    it("disables and enables", () => {
      const name = page.getElement("input", { id: "name" });
      const save = page.getElement("button", { id: "save" });
      expect([name.disabled, save.disabled]).toEqual([true, false]);
      name.disabled = false;
      save.disabled = true;
      expect([name.disabled, save.disabled]).toEqual([false, true]);
      expect(save.getAttribute("disabled")).toBe("");
    });

    it.each([
      ["a", "href", "href"],
      ["a", "target", "target"],
      ["a", "rel", "rel"],
      ["a", "download", "download"],
      ["a", "hreflang", "hreflang"],
      ["a", "type", "type"],
      ["a", "ping", "ping"],
      ["img", "src", "src"],
      ["img", "alt", "alt"],
      ["img", "srcset", "srcset"],
      ["img", "sizes", "sizes"],
      ["img", "useMap", "usemap"],
      ["input", "name", "name"],
      ["input", "placeholder", "placeholder"],
      ["input", "accept", "accept"],
      ["input", "pattern", "pattern"],
      ["textarea", "name", "name"],
      ["textarea", "placeholder", "placeholder"],
      ["select", "name", "name"],
      ["checkbox", "name", "name"],
      ["radio", "name", "name"],
      ["button", "name", "name"],
      ["button", "value", "value"],
      ["optgroup", "label", "label"],
      ["form", "name", "name"],
      ["form", "action", "action"],
      ["form", "target", "target"],
      ["form", "rel", "rel"],
      ["fieldset", "name", "name"],
      ["audio", "src", "src"],
      ["video", "src", "src"],
      ["video", "poster", "poster"],
      ["iframe", "src", "src"],
      ["iframe", "name", "name"],
      ["iframe", "allow", "allow"],
      ["p", "id", "id"],
      ["p", "title", "title"],
      ["p", "lang", "lang"],
      ["p", "accessKey", "accesskey"],
      ["label", "htmlFor", "for"],
    ] as const)("reads and changes the text of %s.%s", (kind, property, attribute) => {
      const element = page.createElement(kind) as IElement & Record<typeof property, string>;
      expect(element[property]).toBe("");
      element.setAttribute(attribute, "/a b");
      expect(element[property]).toBe("/a b");
      element[property] = "é";
      expect(element.getAttribute(attribute)).toBe("é");
      element[property] = "";
      expect(element.getAttribute(attribute)).toBe("");
      expect(() => (element[property] = 1 as never)).toThrow(
        new TypeError(`The ${property} must be a string, not 1`),
      );
    });

    it.each([
      ["input", "required", "required"],
      ["input", "readOnly", "readonly"],
      ["input", "disabled", "disabled"],
      ["input", "multiple", "multiple"],
      ["textarea", "required", "required"],
      ["textarea", "readOnly", "readonly"],
      ["textarea", "disabled", "disabled"],
      ["select", "required", "required"],
      ["select", "disabled", "disabled"],
      ["select", "multiple", "multiple"],
      ["checkbox", "required", "required"],
      ["checkbox", "disabled", "disabled"],
      ["radio", "required", "required"],
      ["radio", "disabled", "disabled"],
      ["button", "disabled", "disabled"],
      ["option", "disabled", "disabled"],
      ["optgroup", "disabled", "disabled"],
      ["fieldset", "disabled", "disabled"],
      ["form", "noValidate", "novalidate"],
      ["img", "isMap", "ismap"],
      ["details", "open", "open"],
      ["dialog", "open", "open"],
      ["audio", "autoplay", "autoplay"],
      ["audio", "controls", "controls"],
      ["audio", "loop", "loop"],
      ["video", "autoplay", "autoplay"],
      ["video", "controls", "controls"],
      ["video", "loop", "loop"],
      ["p", "hidden", "hidden"],
      ["p", "inert", "inert"],
    ] as const)("sets and unsets %s.%s", (kind, property, attribute) => {
      const element = page.createElement(kind) as IElement & Record<typeof property, boolean>;
      expect(element[property]).toBe(false);
      element[property] = true;
      expect(element[property]).toBe(true);
      expect(element.getAttribute(attribute)).toBe("");
      element[property] = false;
      expect(element[property]).toBe(false);
      expect(element.getAttribute(attribute)).toBeUndefined();
      element.setAttribute(attribute, "false");
      expect(element[property]).toBe(true);
    });

    type AnyAria = IElement & Record<string, unknown>;

    /** What reading the property gives for each text of the attribute. */
    const readAll = (property: string, attribute: string, texts: readonly string[]): unknown[] => {
      const element = page.createElement("li") as AnyAria;
      return texts.map((text) => {
        element.setAttribute(attribute, text);
        return element[property];
      });
    };

    /** What the attribute is once the property is set to each value. */
    const writeAll = (property: string, attribute: string, values: readonly unknown[]) => {
      const element = page.createElement("li") as AnyAria;
      return values.map((value) => {
        element[property] = value;
        return element.getAttribute(attribute);
      });
    };

    const errorOf = (property: string, value: unknown) => () =>
      ((page.createElement("li") as AnyAria)[property] = value);

    it.each([
      ["ariaAtomic", "aria-atomic", []],
      ["ariaBusy", "aria-busy", []],
      ["ariaChecked", "aria-checked", ["mixed"]],
      ["ariaCurrent", "aria-current", ["page", "step", "location", "date", "time"]],
      ["ariaDisabled", "aria-disabled", []],
      ["ariaExpanded", "aria-expanded", []],
      ["ariaHasPopup", "aria-haspopup", ["menu", "listbox", "tree", "grid", "dialog"]],
      ["ariaHidden", "aria-hidden", []],
      ["ariaInvalid", "aria-invalid", ["grammar", "spelling"]],
      ["ariaModal", "aria-modal", []],
      ["ariaMultiLine", "aria-multiline", []],
      ["ariaMultiSelectable", "aria-multiselectable", []],
      ["ariaPressed", "aria-pressed", ["mixed"]],
      ["ariaReadOnly", "aria-readonly", []],
      ["ariaRequired", "aria-required", []],
      ["ariaSelected", "aria-selected", []],
    ])("has the boolean %s", (property, attribute, choices) => {
      expect((page.createElement("li") as AnyAria)[property]).toBe(false);
      expect(readAll(property, attribute, ["true", "TRUE", "false", "", "undefined"])).toEqual([
        true,
        true,
        false,
        false,
        false,
      ]);
      expect(readAll(property, attribute, choices)).toEqual(choices);
      const isOpen = ["ariaCurrent", "ariaInvalid"].includes(property);
      expect(readAll(property, attribute, ["other", "FALSE"])).toEqual([isOpen, false]);
      expect(writeAll(property, attribute, [true, false, ...choices])).toEqual([
        "true",
        "false",
        ...choices,
      ]);
      const expected = ["true", "false", ...choices.map((choice) => `"${choice}"`)].join(", ");
      for (const [value, text] of [
        ["other", '"other"'],
        ["true", '"true"'],
        [undefined, "undefined"],
        [1, "1"],
      ]) {
        expect(errorOf(property as string, value)).toThrow(
          new TypeError(`The ${property} must be one of ${expected}, not ${text}`),
        );
      }
    });

    it.each([
      ["ariaAutoComplete", "aria-autocomplete", ["inline", "list", "both", "none"]],
      ["ariaLive", "aria-live", ["assertive", "polite", "off"]],
      ["ariaOrientation", "aria-orientation", ["horizontal", "vertical"]],
      ["ariaRelevant", "aria-relevant", ["additions", "removals", "text", "all", "additions text"]],
      ["ariaSort", "aria-sort", ["ascending", "descending", "none", "other"]],
    ])("has the choices of %s", (property, attribute, choices) => {
      expect((page.createElement("li") as AnyAria)[property]).toBeUndefined();
      expect(readAll(property, attribute, choices)).toEqual(choices);
      expect(readAll(property, attribute, [choices[0].toUpperCase(), "wrong", ""])).toEqual([
        choices[0],
        undefined,
        undefined,
      ]);
      const values = [...choices, undefined];
      expect(writeAll(property, attribute, values)).toEqual(values);
      const expected = choices.map((choice) => `"${choice}"`).join(", ");
      expect(errorOf(property, true)).toThrow(
        new TypeError(`The ${property} must be one of ${expected}, undefined, not true`),
      );
    });

    it.each([
      ["ariaColCount", "aria-colcount", false],
      ["ariaColIndex", "aria-colindex", false],
      ["ariaColSpan", "aria-colspan", false],
      ["ariaLevel", "aria-level", false],
      ["ariaPosInSet", "aria-posinset", false],
      ["ariaRowCount", "aria-rowcount", false],
      ["ariaRowIndex", "aria-rowindex", false],
      ["ariaRowSpan", "aria-rowspan", false],
      ["ariaSetSize", "aria-setsize", false],
      ["ariaValueMax", "aria-valuemax", true],
      ["ariaValueMin", "aria-valuemin", true],
      ["ariaValueNow", "aria-valuenow", true],
    ])("has the number %s", (property, attribute, hasDecimals) => {
      expect((page.createElement("li") as AnyAria)[property]).toBeUndefined();
      expect(readAll(property, attribute, ["2", " 0 ", "-1", "", " ", "x", "1.5"])).toEqual([
        2,
        0,
        -1,
        undefined,
        undefined,
        undefined,
        hasDecimals ? 1.5 : undefined,
      ]);
      expect(writeAll(property, attribute, [3, undefined, -1])).toEqual(["3", undefined, "-1"]);
      const expected = hasDecimals ? "a number" : "a whole number";
      for (const [value, text] of [
        ["2", '"2"'],
        [Number.NaN, "NaN"],
      ]) {
        expect(errorOf(property as string, value)).toThrow(
          new TypeError(`The ${property} must be ${expected} or undefined, not ${text}`),
        );
      }
      if (!hasDecimals) expect(errorOf(property, 1.5)).toThrow(TypeError);
    });

    it.each([
      ["ariaBrailleLabel", "aria-braillelabel"],
      ["ariaBrailleRoleDescription", "aria-brailleroledescription"],
      ["ariaColIndexText", "aria-colindextext"],
      ["ariaDescription", "aria-description"],
      ["ariaKeyShortcuts", "aria-keyshortcuts"],
      ["ariaLabel", "aria-label"],
      ["ariaPlaceholder", "aria-placeholder"],
      ["ariaRoleDescription", "aria-roledescription"],
      ["ariaRowIndexText", "aria-rowindextext"],
      ["ariaValueText", "aria-valuetext"],
    ])("has the text %s", (property, attribute) => {
      expect((page.createElement("li") as AnyAria)[property]).toBe("");
      expect(readAll(property, attribute, ["É x", ""])).toEqual(["É x", ""]);
      expect(writeAll(property, attribute, ["a", ""])).toEqual(["a", ""]);
      expect(errorOf(property, undefined)).toThrow(
        new TypeError(`The ${property} must be a string, not undefined`),
      );
    });

    it("has every role of the standard", () => {
      expect(page.createElement("li").role).toBeUndefined();
      expect(readAll("role", "role", ROLES)).toEqual(ROLES);
      expect(writeAll("role", "role", ROLES)).toEqual(ROLES);
      expect(readAll("role", "role", ["Menu", "none presentation", "x"])).toEqual([
        "menu",
        undefined,
        undefined,
      ]);
      expect(writeAll("role", "role", ["tab", undefined])).toEqual(["tab", undefined]);
      expect(errorOf("role", "x")).toThrow(
        new TypeError('The role must be a role of the ARIA standard or undefined, not "x"'),
      );
    });

    /** The same as the functions above, for the attributes of one kind. */
    const readOf = (kind: CreatableElementKind, property: string, texts: readonly string[]) => {
      const element = page.createElement(kind) as AnyAria;
      const missing = element[property];
      return [
        missing,
        ...texts.map((text) => {
          element.setAttribute(property.toLowerCase(), text);
          return element[property];
        }),
      ];
    };

    const writeOf = (kind: CreatableElementKind, property: string, values: readonly unknown[]) => {
      const element = page.createElement(kind) as AnyAria;
      return values.map((value) => {
        element[property] = value;
        return element.getAttribute(property.toLowerCase());
      });
    };

    const errorFor = (kind: CreatableElementKind, property: string, value: unknown) => () =>
      ((page.createElement(kind) as AnyAria)[property] = value);

    it.each([
      [
        "input",
        "type",
        "text",
        "text search tel url email password number range date month week time datetime-local color file hidden submit image reset button",
      ],
      ["button", "type", "submit", "submit button reset"],
      ["form", "method", "get", "get post dialog"],
      [
        "form",
        "enctype",
        "application/x-www-form-urlencoded",
        "application/x-www-form-urlencoded multipart/form-data text/plain",
      ],
      ["form", "autocomplete", "on", "on off"],
      ["img", "loading", "eager", "eager lazy"],
      ["iframe", "loading", "eager", "eager lazy"],
      ["img", "decoding", "auto", "sync async auto"],
      ["img", "fetchPriority", "auto", "high low auto"],
    ] as const)("has the choices of %s.%s, or %s", (kind, property, byDefault, all) => {
      const choices = wordsOf(all);
      expect(readOf(kind, property, choices)).toEqual([byDefault, ...choices]);
      expect(readOf(kind, property, ["", "wrong", choices[1].toUpperCase()])).toEqual([
        byDefault,
        byDefault,
        byDefault,
        choices[1],
      ]);
      expect(writeOf(kind, property, choices)).toEqual(choices);
      const expected = choices.map((choice) => `"${choice}"`).join(", ");
      expect(errorFor(kind, property, "wrong")).toThrow(
        new TypeError(`The ${property} must be one of ${expected}, not "wrong"`),
      );
      expect(errorFor(kind, property, undefined)).toThrow(TypeError);
    });

    it.each([
      ["th", "scope", "row col rowgroup colgroup"],
      ["audio", "preload", "none metadata auto"],
      ["video", "preload", "none metadata auto"],
      [
        "a",
        "referrerPolicy",
        "no-referrer no-referrer-when-downgrade origin origin-when-cross-origin same-origin strict-origin strict-origin-when-cross-origin unsafe-url",
      ],
      [
        "img",
        "referrerPolicy",
        "no-referrer no-referrer-when-downgrade origin origin-when-cross-origin same-origin strict-origin strict-origin-when-cross-origin unsafe-url",
      ],
      [
        "iframe",
        "referrerPolicy",
        "no-referrer no-referrer-when-downgrade origin origin-when-cross-origin same-origin strict-origin strict-origin-when-cross-origin unsafe-url",
      ],
      ["p", "dir", "ltr rtl auto"],
      ["p", "inputMode", "none text tel url email numeric decimal search"],
      ["p", "enterKeyHint", "enter done go next previous search send"],
    ] as const)("has the choices of %s.%s, or none", (kind, property, all) => {
      const choices = wordsOf(all);
      expect(readOf(kind, property, [...choices, "wrong", ""])).toEqual([
        undefined,
        ...choices,
        undefined,
        undefined,
      ]);
      const values = [...choices, undefined];
      expect(writeOf(kind, property, values)).toEqual(values);
      const expected = choices.map((choice) => `"${choice}"`).join(", ");
      expect(errorFor(kind, property, "wrong")).toThrow(
        new TypeError(`The ${property} must be one of ${expected}, undefined, not "wrong"`),
      );
    });

    it.each(["img", "audio", "video"] as const)("has the crossOrigin of %s", (kind) => {
      expect(readOf(kind, "crossOrigin", ["use-credentials", "anonymous", "", "other"])).toEqual([
        undefined,
        "use-credentials",
        "anonymous",
        "anonymous",
        "anonymous",
      ]);
      const values = ["use-credentials", "anonymous", undefined];
      expect(writeOf(kind, "crossOrigin", values)).toEqual(values);
      expect(errorFor(kind, "crossOrigin", "other")).toThrow(
        new TypeError(
          'The crossOrigin must be one of "anonymous", "use-credentials", undefined, not "other"',
        ),
      );
    });

    it.each([
      ["draggable", ["true", "false"], undefined, "true, false, undefined"],
      ["spellcheck", ["true", "false"], true, "true, false, undefined"],
      ["translate", ["yes", "no"], true, "true, false, undefined"],
      ["contentEditable", ["true", "false"], true, 'true, false, "plaintext-only", undefined'],
    ] as const)("has the boolean %s, or none", (property, texts, empty, expected) => {
      expect(readOf("p", property, [...texts, "", "wrong", texts[0].toUpperCase()])).toEqual([
        undefined,
        true,
        false,
        empty,
        undefined,
        true,
      ]);
      expect(writeOf("p", property, [true, false, undefined])).toEqual([...texts, undefined]);
      for (const wrong of ["true", ""]) {
        expect(errorFor("p", property, wrong)).toThrow(
          new TypeError(`The ${property} must be one of ${expected}, not "${wrong}"`),
        );
      }
    });

    it("can be edited without styles", () => {
      expect(readOf("p", "contentEditable", ["plaintext-only"])[1]).toBe("plaintext-only");
      expect(writeOf("p", "contentEditable", ["plaintext-only"])).toEqual(["plaintext-only"]);
    });

    it.each(["input", "textarea", "select"] as const)("has the autocomplete of %s", (kind) => {
      const places = ["home", "work", "mobile", "fax", "pager"];
      const all = [
        "on",
        "off",
        ...FIELDS,
        ...CONTACT_FIELDS,
        ...FIELDS.map((field) => `shipping ${field}`),
        ...places.map((place) => `${place} tel`),
        ...CONTACT_FIELDS.map((field) => `billing work ${field}`),
      ];
      expect(readOf(kind, "autocomplete", all)).toEqual([undefined, ...all]);
      expect(writeOf(kind, "autocomplete", [...all, undefined])).toEqual([...all, undefined]);
      expect(readOf(kind, "autocomplete", ["  Shipping \n EMAIL "])[1]).toBe("shipping email");
      const wrong = ["", "emial", "shipping", "shipping off", "work name", "a email", "email a"];
      expect(new Set(readOf(kind, "autocomplete", wrong))).toEqual(new Set([undefined]));
      for (const value of [...wrong, "EMAIL"]) {
        expect(errorFor(kind, "autocomplete", value)).toThrow(
          new TypeError(
            `The autocomplete must be what a browser can fill a field with, e.g. "email" or "off", or undefined, not "${value}"`,
          ),
        );
      }
      expect(errorFor(kind, "autocomplete", ["email"])).toThrow(TypeError);
    });

    it("has the step of an input", () => {
      expect(
        readOf("input", "step", ["2", " 0.5 ", "any", "ANY", "0", "-1", "", "x", "Infinity"]),
      ).toEqual([undefined, 2, 0.5, "any", "any", ...Array<undefined>(5).fill(undefined)]);
      expect(writeOf("input", "step", [0.5, "any", undefined])).toEqual(["0.5", "any", undefined]);
      for (const wrong of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, true]) {
        expect(errorFor("input", "step", wrong)).toThrow(
          new TypeError(`The step must be a number over 0, "any" or undefined, not ${wrong}`),
        );
      }
      expect(errorFor("input", "step", "2")).toThrow(TypeError);
    });

    const DATE = "2030-01-31";

    describe.each(["min", "max"] as const)("the %s of an input", (property) => {
      const limitsOf = (type: InputType | undefined, texts: readonly string[]): unknown[] => {
        const input = page.createElement("input");
        if (type !== undefined) input.setAttribute("type", type);
        return texts.map((text) => {
          input.setAttribute(property, text);
          return input[property];
        });
      };

      const setLimit = (type: InputType | undefined, value: unknown) => {
        const input = page.createElement("input");
        if (type !== undefined) input.type = type;
        input[property] = value as undefined;
        return input.getAttribute(property);
      };

      it.each([
        ["number", "a number", ["18", "-0.5"], [DATE, "", "x", "0x10", "+5", "5.", "a5", "5a"]],
        ["range", "a number", ["18"], [DATE, "08:30"]],
        [
          "date",
          `a date such as "${DATE}"`,
          [DATE, "2028-02-29", "2000-02-29", "2030-04-30", "2030-12-01", "12030-01-01"],
          [
            "2030-02-29",
            "2100-02-29",
            "2028-02-30",
            "2030-04-31",
            "2030-06-31",
            "2030-09-31",
            "2030-11-31",
            "2030-01-32",
            "2030-01-00",
            "2030-13-01",
            "2030-00-01",
            "0000-01-01",
            "18",
            "2030-01",
            "203-01-01",
            "2030-1-1",
            ` ${DATE}`,
            `${DATE} `,
            `${DATE}T08:30`,
            "2030/01/31",
            "",
          ],
        ],
        [
          "month",
          'a month such as "2030-01"',
          ["2030-01", "2030-10", "2030-12", "0001-09"],
          ["2030-13", "2030-00", "0000-01", "2030-1", DATE, "a2030-01", "2030"],
        ],
        [
          "week",
          'a week such as "2030-W05"',
          ["2030-W05", "2030-W10", "2030-W52", "2026-W53", "2020-W53", "2000-W52"],
          [
            "2030-W53",
            "2000-W53",
            "2100-W53",
            "2025-W53",
            "2030-W00",
            "2030-W54",
            "2030-W5",
            "0000-W01",
            "2030-05",
            "a2030-W05",
            "2030-W050",
          ],
        ],
        [
          "time",
          'a time such as "08:30"',
          ["08:30", "19:00", "23:59", "08:30:15", "08:30:15.5", "08:30:15.125"],
          ["24:00", "08:60", "8:30", "08:30:60", "08:30:15.", "08:30:15.1234", "a08:30", "08:30a"],
        ],
        [
          "datetime-local",
          `a date and a time such as "${DATE}T08:30"`,
          [`${DATE}T08:30`, `${DATE}T08:30:15`],
          [DATE, "08:30", `${DATE} 08:30`, "2030-02-30T08:30", `${DATE}T24:00`, `${DATE}T08:30T1`],
        ],
      ] as const)("depends on its type: %s", (type, expected, right, wrong) => {
        const isNumber = expected === "a number";
        const values = right.map((text) => (isNumber ? Number(text) : text));
        expect(limitsOf(type, right)).toEqual(values);
        expect(limitsOf(type, wrong)).toEqual(wrong.map(() => undefined));
        expect(values.map((value) => setLimit(type, value))).toEqual(right);
        expect(setLimit(type, undefined)).toBeUndefined();
        for (const value of wrong) {
          expect(() => setLimit(type, value)).toThrow(
            new TypeError(`The ${property} must be ${expected} or undefined, not "${value}"`),
          );
        }
        expect(() => setLimit(type, isNumber ? "18" : 18)).toThrow(TypeError);
      });

      it.each([undefined, "text"] as const)("is any of them for the type %s", (type) => {
        const texts = [DATE, "2030-01", "2030-W05", "08:30", `${DATE}T08:30`];
        expect(limitsOf(type, ["18", ...texts, "x", ""])).toEqual([
          18,
          ...texts,
          undefined,
          undefined,
        ]);
        expect([18, ...texts, undefined].map((value) => setLimit(type, value))).toEqual([
          "18",
          ...texts,
          undefined,
        ]);
        expect(() => setLimit(type, "18")).toThrow(
          new TypeError(
            `The ${property} must be a number, a date or a time such as "2030-01-31" or "08:30", or undefined, not "18"`,
          ),
        );
      });

      it("is missing at first, and reads the type in any case", () => {
        const input = page.createElement("input");
        expect(input[property]).toBeUndefined();
        input.setAttribute("type", "NUMBER");
        input.setAttribute(property, DATE);
        expect(input[property]).toBeUndefined();
      });
    });

    it("keeps the kind of an input when its type changes", () => {
      const input = page.createElement("input");
      input.type = "email";
      expect([input.type, input.kind]).toEqual(["email", "input"]);
      for (const type of ["checkbox", "radio"]) {
        expect(() => (input.type = type as never)).toThrow(TypeError);
      }
    });

    it("has a property only on the kinds that need it", () => {
      const has = (kind: CreatableElementKind, property: string): boolean =>
        property in page.createElement(kind);
      expect([has("a", "rel"), has("li", "rel"), has("img", "href")]).toEqual([true, false, false]);
      expect([has("option", "name"), has("button", "required")]).toEqual([false, false]);
      expect([has("select", "placeholder"), has("checkbox", "readOnly")]).toEqual([false, false]);
      expect([has("checkbox", "value"), has("radio", "value")]).toEqual([false, true]);
    });

    it("groups the radio buttons by their name", () => {
      const [red, blue] = page.getElements("radio");
      blue.name = "other";
      blue.checked = true;
      expect([red.checked, blue.checked]).toEqual([true, true]);
      red.name = "";
      red.name = "other";
      blue.checked = false;
      red.checked = true;
      blue.checked = true;
      expect([red.checked, blue.checked]).toEqual([false, true]);
    });

    it("reads and changes the value of fields", () => {
      const name = page.getElement("input", { id: "name" });
      const notes = page.getElement("textarea", { id: "notes" });
      expect([name.value, notes.value]).toEqual(["Ada", "a\nb"]);
      name.setAttribute("value", "Bob");
      notes.textContent = "c";
      expect([name.value, notes.value]).toEqual(["Bob", "c"]);
      name.value = "x\r\ny";
      notes.value = "x\r\ny\rz";
      expect([name.value, notes.value]).toEqual(["xy", "x\ny\nz"]);
      name.setAttribute("value", "ignored");
      notes.textContent = "ignored";
      expect([name.value, notes.value]).toEqual(["xy", "x\ny\nz"]);
      expect(page.createElement("input").value).toBe("");
    });

    it("chooses an option", () => {
      const country = page.getElement("select", { id: "country" });
      const belgium = page.getElement("option", { id: "be" });
      expect(country.value).toBe("FR");
      expect(belgium.value).toBe("Belgium");
      country.value = "Belgium";
      expect(country.value).toBe("Belgium");
      belgium.value = "BE";
      expect(country.value).toBe("BE");
      belgium.remove();
      expect(country.value).toBe("FR");
      country.value = "none";
      expect(country.value).toBe("");
      expect(page.createElement("select").value).toBe("");
    });

    it("has the first option that isn't disabled, or the last selected one", () => {
      const list = page.createElement("select");
      for (const value of ["a", "b", "c", "d"]) {
        const option = page.createElement("option");
        option.value = value;
        option.disabled = value === "a";
        if (value === "c" || value === "d") option.setAttribute("title", value);
        list.append(option);
      }
      expect(list.value).toBe("b");
      const other = page.createElement("select");
      for (const value of ["a", "b", "c"]) {
        const option = page.createElement("option");
        option.value = value;
        if (value !== "a") option.setAttribute("selected", "");
        other.append(option);
      }
      expect(other.value).toBe("c");
    });

    it("has the options of its groups, with the spaces of their text collapsed", () => {
      const list = page.createElement("select");
      const group = page.createElement("optgroup");
      const option = page.createElement("option");
      option.textContent = " New\n  York ";
      group.append(option);
      list.append(group);
      expect(list.value).toBe("New York");
    });

    const createOption = (value: string): IOptionElement => {
      const option = page.createElement("option");
      option.value = value;
      return option;
    };

    it("has no first option in a disabled group", () => {
      const list = page.createElement("select");
      const group = page.createElement("optgroup");
      group.disabled = true;
      group.append(createOption("a"));
      list.append(group, createOption("b"));
      expect(list.value).toBe("b");
    });

    it("has only the selected options of a list with several", () => {
      const list = page.createElement("select");
      list.multiple = true;
      const [one, two, three] = [createOption("a"), createOption("b"), createOption("c")];
      list.append(one, two, three);
      expect(list.value).toBe("");
      two.setAttribute("selected", "");
      three.setAttribute("selected", "");
      expect(list.value).toBe("b");
    });

    it("keeps the option of a list when it is disabled then", () => {
      const list = page.createElement("select");
      const [one, two] = [createOption("a"), createOption("b")];
      list.append(one, two);
      one.disabled = true;
      expect(list.value).toBe("a");
    });

    it("keeps the option of a list that can then have several", () => {
      const list = page.createElement("select");
      list.append(createOption("a"), createOption("b"));
      list.multiple = true;
      expect(list.value).toBe("a");
      list.multiple = false;
      expect(list.value).toBe("a");
    });

    it("has the text of an option without a label", () => {
      const option = page.createElement("option");
      option.textContent = " New\n  York ";
      expect(option.label).toBe("New York");
      option.label = "NYC";
      expect([option.label, option.value]).toEqual(["NYC", "New York"]);
      option.label = "";
      expect(option.label).toBe("New York");
      expect(() => (option.label = 1 as never)).toThrow(
        new TypeError("The label must be a string, not 1"),
      );
    });

    it("checks a checkbox and one radio button of each group", () => {
      const done = page.getElement("checkbox", { id: "done" });
      const red = page.getElement("radio", { id: "red" });
      const blue = page.getElement("radio", { id: "blue" });
      expect([done.checked, red.checked, blue.checked]).toEqual([true, true, false]);
      expect([red.value, blue.value]).toEqual(["r", "on"]);
      done.checked = false;
      blue.checked = true;
      blue.value = "b";
      expect([done.checked, red.checked, blue.checked]).toEqual([false, false, true]);
      expect(blue.value).toBe("b");
    });

    it("only unchecks the radio buttons of the same name", () => {
      const form = page.getElement("form", { id: "form" });
      const red = page.getElement("radio", { id: "red" });
      const blue = page.getElement("radio", { id: "blue" });
      const box = page.createElement("checkbox");
      const [first, second] = [0, 1].map(() => page.createElement("radio"));
      box.setAttribute("name", "color");
      form.append(box, first, second);
      blue.checked = false;
      for (const field of [box, first, second]) field.checked = true;
      expect([red, box, first, second].map(({ checked }) => checked)).toEqual(Array(4).fill(true));
      blue.checked = true;
      expect([red.checked, box.checked]).toEqual([false, true]);
    });

    it("follows the attribute of a checkbox that nothing changed", () => {
      const box = page.createElement("checkbox");
      box.setAttribute("checked", "");
      page.body.append(box);
      expect(box.checked).toBe(true);
      box.removeAttribute("checked");
      expect(box.checked).toBe(false);
    });

    it("unchecks the radio buttons of the group that a checked one joins", () => {
      const red = page.getElement("radio", { id: "red" });
      const [outside, green, alone] = [0, 1, 2].map(() => page.createElement("radio"));
      for (const radio of [outside, green]) radio.setAttribute("name", "color");
      for (const radio of [outside, green, alone]) radio.checked = true;
      const box = page.createElement("div");
      page.body.append(outside);
      page.getElement("form", { id: "form" }).append(alone);
      expect(red.checked).toBe(true);
      box.append(green);
      page.getElement("form", { id: "form" }).append(box);
      expect([red, outside, green, alone].map(({ checked }) => checked)).toEqual([
        false,
        true,
        true,
        true,
      ]);
    });

    it("refuses what is not a string", () => {
      const name = page.getElement("input", { id: "name" });
      const red = page.getElement("radio", { id: "red" });
      const wrong = 1 as never;
      const attribute = "The name of an attribute must be a string that isn't empty, not";
      const attempts: [string, () => void][] = [
        ["The id must be a string, not 1", () => (name.id = wrong)],
        ["The text must be a string, not 1", () => (name.textContent = wrong)],
        ["The value must be a string, not 1", () => (name.value = wrong)],
        ["The value must be a string, not 1", () => (red.value = wrong)],
        [
          "The value of an attribute must be a string, not 1",
          () => name.setAttribute("title", wrong),
        ],
        [`${attribute} ""`, () => name.setAttribute("", "")],
        [`${attribute} 1`, () => name.getAttribute(wrong)],
        [`${attribute} 1`, () => name.removeAttribute(wrong)],
      ];
      for (const [message, attempt] of attempts) expect(attempt).toThrow(new TypeError(message));
    });

    it("shows its kind but not the whole page when it is printed", () => {
      const keys = Object.keys(page.getElement("button", { id: "save" }));
      expect(keys).toContain("kind");
      expect(keys).not.toContain("dom");
    });
  });

  describe("adding and removing elements", () => {
    it("creates each kind", () => {
      expect(page.createElement("li").kind).toBe("li");
      const checkbox = page.createElement("checkbox");
      expect([checkbox.kind, checkbox.getAttribute("type")]).toEqual(["checkbox", "checkbox"]);
      expect(page.createElement("radio").getAttribute("type")).toBe("radio");
      expect(page.createElement("input").getAttribute("type")).toBeUndefined();
      expect(() => page.createElement("body" as "li")).toThrow(
        new TypeError("A page has only one body"),
      );
      expect(() => page.createElement("script" as "li")).toThrow(TypeError);
    });

    it("appends, moves and removes", () => {
      const tasks = page.getElement("ul", { id: "tasks" });
      const [one, two] = tasks.getElements("li");
      const three = page.createElement("li");
      three.textContent = "Three";
      expect(three.closest("ul")).toBeUndefined();
      tasks.append(three, one);
      expect(tasks.getElements("li")).toEqual([two, three, one]);
      expect(tasks.textContent).toBe("All:Two boldThreeOne");
      three.remove();
      three.remove();
      expect(tasks.getElements("li")).toEqual([two, one]);
      page.body.append(three);
      expect(three.closest("body")).toBe(page.body);
    });

    it("refuses what can't be moved, without moving the others", () => {
      const tasks = page.getElement("ul", { id: "tasks" });
      const [one] = tasks.getElements("li");
      const three = page.createElement("li");
      const itself = new TypeError("An element can't contain itself");
      expect(() => one.append(three, tasks)).toThrow(itself);
      expect(() => one.append(one)).toThrow(itself);
      expect(() => one.append(page.body)).toThrow("The body can't be moved or removed");
      expect(() => page.body.remove()).toThrow("The body can't be moved or removed");
      const foreign = createDeterministic().asManual().create().createElement("li");
      for (const wrong of [foreign, "text", null, {}]) {
        expect(() => one.append(wrong as never)).toThrow(
          "append() takes elements of this page, from createElement() for new ones",
        );
      }
      expect(three.closest("ul")).toBeUndefined();
      expect(one.closest("ul")).toBe(tasks);
    });
  });

  describe("the focus", () => {
    it("goes from one element to the other", () => {
      const log: string[] = [];
      const notes = page.getElement("textarea", { id: "notes" });
      const help = page.getElement("a", { id: "help" });
      const save = page.getElement("button", { id: "save" });
      recordFocus(log, notes, help, save);
      notes.focus();
      notes.focus();
      help.focus();
      save.blur();
      expect(log).toEqual(["focus:notes", "blur:notes", "focus:help"]);
      help.blur();
      help.blur();
      expect(log).toEqual(["focus:notes", "blur:notes", "focus:help", "blur:help"]);
    });

    it("doesn't go to what can't have it", () => {
      const log: string[] = [];
      const name = page.getElement("input", { id: "name" });
      const title = page.getElement("h1", { id: "title" });
      const detached = page.createElement("input");
      const plainLink = page.createElement("a");
      page.body.append(plainLink);
      recordFocus(log, name, title, detached, plainLink);
      for (const element of [name, title, detached, plainLink]) element.focus();
      expect(log).toEqual([]);
      title.setAttribute("tabindex", "-1");
      title.focus();
      expect(log).toEqual(["focus:title"]);
      name.focus();
      expect(log).toEqual(["focus:title"]);
    });

    it("goes to a link, but not to another element with an address", () => {
      const log: string[] = [];
      const link = page.createElement("a");
      const title = page.getElement("h1", { id: "title" });
      page.body.append(link);
      recordFocus(log, link, title);
      link.id = "link";
      for (const element of [title, link]) {
        element.setAttribute("href", "/");
        element.focus();
      }
      expect(log).toEqual(["focus:link"]);
    });

    it("goes where a listener sends it", () => {
      const log: string[] = [];
      const notes = page.getElement("textarea", { id: "notes" });
      const help = page.getElement("a", { id: "help" });
      const save = page.getElement("button", { id: "save" });
      notes.focus();
      recordFocus(log, notes, help, save);
      notes.onBlur(() => save.focus());
      help.focus();
      expect(log).toEqual(["blur:notes", "focus:save"]);
    });
  });

  describe("listeners", () => {
    it("are called until they are disposed of", () => {
      const save = page.getElement("button", { id: "save" });
      const handler = vi.fn();
      const first = save.onFocus(handler);
      const second = save.onFocus(handler);
      save.focus();
      expect(handler).toHaveBeenCalledTimes(2);
      first.dispose();
      first.dispose();
      save.blur();
      save.focus();
      expect(handler).toHaveBeenCalledTimes(3);
      second[Symbol.dispose]();
      save.blur();
      save.focus();
      expect(handler).toHaveBeenCalledTimes(3);
    });

    it("must be functions, with a valid shortcut", () => {
      const error = new TypeError("The handler must be a function, not undefined");
      expect(() => page.onClick(undefined as never)).toThrow(error);
      expect(() => page.onKeyDown("Enter", undefined as never)).toThrow(error);
      for (const wrong of ["Contol+S", "Shift+Control+S", "Control+", "s", "F13", "", "S ", 1]) {
        expect(() => page.onKeyDown(wrong as "Enter", () => {})).toThrow(
          /^A shortcut must be a key after its modifiers, in this order/,
        );
      }
    });
  });
});
