import { expectTypeOf, test } from "vite-plus/test";
import {
  createWebPageProvider as createDeterministic,
  type IElementUser,
  type IManualWebPageProvider,
  type IPageUser,
  type ISelectUser,
  type ITextFieldUser,
} from "../src/deterministic.ts";
import {
  createWebPageProvider,
  type AnyElement,
  type AriaRole,
  type DateText,
  type IButtonElement,
  type ICheckboxElement,
  type IElement,
  type IInputElement,
  type InputLimit,
  type InputType,
  type IPointerEventReceiver,
  type IPreparedSwap,
  type IWebPageProvider,
  type Shortcut,
} from "../src/index.ts";

// Never run: only TypeScript reads them.
const check = (
  _check: (page: IWebPageProvider, manual: IManualWebPageProvider) => void,
): void => {};

test("the kind gives the type of an element", () => {
  check((page) => {
    expectTypeOf(page.getElement("button", { id: "a" })).toEqualTypeOf<IButtonElement>();
    expectTypeOf(page.getElement("input", { id: "a" })).toEqualTypeOf<IInputElement>();
    expectTypeOf(page.getElements("checkbox")).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(page.createElement("li")).toEqualTypeOf<IElement<"li">>();
    expectTypeOf(page.body.closest("body")).toEqualTypeOf<IElement<"body"> | undefined>();
    // @ts-expect-error: the id is missing
    page.getElement("button");
    // @ts-expect-error: unknown kind
    page.getElements("buton");
    // @ts-expect-error: a page has only one body
    page.createElement("body");
    // @ts-expect-error: a button isn't checked
    expectTypeOf(page.getElement("button", { id: "a" }).checked);
    // @ts-expect-error: a text field isn't checked
    expectTypeOf(page.getElement("input", { id: "a" }).checked);
    // @ts-expect-error: a checkbox has no text value
    expectTypeOf(page.createElement("checkbox").value);
    // @ts-expect-error: it may be missing
    page
      .getElements("ul")
      .find(({ id }) => id === "a")
      .remove();
  });
});

test("the last part of a selector gives the type of an element", () => {
  check((page, manual) => {
    const id = String(Math.random());
    const isDone = Math.random() > 0.5;
    expectTypeOf(page.getElement("input#a")).toEqualTypeOf<IInputElement>();
    expectTypeOf(page.getElement(`button#a-${id}`)).toEqualTypeOf<IButtonElement>();
    expectTypeOf(page.getElements("checkbox.a")).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(page.getElements("ul#a.b.c li > button")).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.getElements(`ul#a-${id} > li.b`)).toEqualTypeOf<readonly IElement<"li">[]>();
    expectTypeOf(page.body.getElements("ul > li")).toEqualTypeOf<readonly IElement<"li">[]>();
    expectTypeOf(page.getElements(isDone ? "li.done" : "li")).toEqualTypeOf<
      readonly IElement<"li">[]
    >();
    expectTypeOf(page.getElements('input.a[required][title="a, b > ul"]')).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(page.getElements(`ul[title="${id}"] > button`)).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.getElements('button[a^="b"][c$="d"][e*="f"][g]')).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.getElements(`form[a*="${id}"] > input`)).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(
      page.getElements('ul:not(.a) > checkbox#a.b[c]:not(.d):not([e]):not([f*=") > li"])'),
    ).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(page.getElements(`button:not(.a-${id})`)).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.getElements("form > input, ul checkbox.a")).toEqualTypeOf<
      readonly (IInputElement | ICheckboxElement)[]
    >();
    expectTypeOf(
      page.getElements("checkbox", { classNames: ["md:flex"], attributes: { a: true, b: id } }),
    ).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(
      manual.body.getElements("select", { classNames: ["a"] })[0].user,
    ).toEqualTypeOf<ISelectUser>();
    for (const field of manual.getElements("input, select")) {
      if (field.kind === "select") field.user.selectOption("a");
      else field.user.type("a");
      // @ts-expect-error: only one of them has it
      expectTypeOf(field.user.type);
    }
    expectTypeOf(manual.getElement("input#a").user).toEqualTypeOf<ITextFieldUser>();
    expectTypeOf(manual.getElements("form select.a")[0].user).toEqualTypeOf<ISelectUser>();
    expectTypeOf(manual.body.getElements("form > input")[0].user).toEqualTypeOf<ITextFieldUser>();
  });
});

test("a selector gives the type of an input", () => {
  check((page, manual) => {
    const id = String(Math.random());
    const age = page.getElement("input#age[type='number']");
    expectTypeOf(age).toEqualTypeOf<IInputElement<"number">>();
    expectTypeOf(age).toExtend<IInputElement>();
    expectTypeOf(age.min).toEqualTypeOf<number | undefined>();
    expectTypeOf(age.type).toEqualTypeOf<"number">();
    expectTypeOf(page.getElement('input#a[type="range"]').max).toEqualTypeOf<number | undefined>();
    const day = page.getElement(`input#a-${id}[type='date']`);
    expectTypeOf(day.min).toEqualTypeOf<DateText | undefined>();
    day.min = "2030-01-31";
    // @ts-expect-error: a month
    day.min = "2030-01";
    // @ts-expect-error: a number
    day.min = 18;
    // @ts-expect-error: a date
    age.min = "2030-01-31";
    expectTypeOf(page.getElements("form input.a[required][type='month']")).toEqualTypeOf<
      readonly IInputElement<"month">[]
    >();
    expectTypeOf(page.getElements("input[type='week'], input[type='time'], ul")).toEqualTypeOf<
      readonly (IInputElement<"week"> | IInputElement<"time"> | IElement<"ul">)[]
    >();
    expectTypeOf(page.getElements("input:not([type='date'])")).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(page.getElements("input[type^='date']")).toEqualTypeOf<readonly IInputElement[]>();
    expectTypeOf(page.getElements("input[type='other']")).toEqualTypeOf<readonly IInputElement[]>();
    expectTypeOf(page.getElements("form[a='input[type=\"date\"]'] > input")).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(page.getElements("button[type='reset']")).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.createElement("input[type='datetime-local']")).toEqualTypeOf<
      IInputElement<"datetime-local">
    >();
    expectTypeOf(page.createElement('input[type="date"]').max).toEqualTypeOf<
      DateText | undefined
    >();
    expectTypeOf(manual.getElement("input#a[type='number']").user).toEqualTypeOf<ITextFieldUser>();
    expectTypeOf(manual.getElement("input#a[type='number']").min).toEqualTypeOf<
      number | undefined
    >();
    expectTypeOf(manual.createElement("input[type='number']").min).toEqualTypeOf<
      number | undefined
    >();
    createDeterministic().asManual((options) =>
      options.withInitialBody((body) =>
        body
          .withElement("input[type='number']", { id: "age", value: "18" })
          // @ts-expect-error: an unknown type
          .withElement("input[type='nomber']"),
      ),
    );
    // @ts-expect-error: an unknown type
    page.getElement("input#a[type='nomber']");
    // @ts-expect-error: two different quotes
    page.getElement("input#a[type='number\"]");
    // @ts-expect-error: the id is missing
    page.getElement("input[type='number']");
    // @ts-expect-error: only the type
    page.getElement("input#a[name='b']");
    // @ts-expect-error: only for an input
    page.getElement("button#a[type='reset']");
    // @ts-expect-error: "checkbox" is a kind
    page.getElement("input#a[type='checkbox']");
    // @ts-expect-error: "checkbox" is a kind
    page.getElements("form input[type='checkbox']");
    // @ts-expect-error: "radio" is a kind
    page.createElement("input[type='radio']");
    // @ts-expect-error: only the type
    page.createElement("input#a[type='number']");
    // @ts-expect-error: two different quotes
    page.getElements("input[title='a\"]");
  });
});

test("a selector with a mistake doesn't compile", () => {
  check((page) => {
    // @ts-expect-error: unknown kind
    page.getElement("inputt#a");
    // @ts-expect-error: no id
    page.getElement("input.a");
    // @ts-expect-error: more than an id
    page.getElement("input#a.b");
    // @ts-expect-error: more than one element
    page.getElement("form input#a");
    // @ts-expect-error: the id is empty
    page.getElement("input#");
    // @ts-expect-error: an id of CSS doesn't start with a digit
    page.getElement("input#1");
    // @ts-expect-error: unknown kind in the first part
    page.getElements("uul > li");
    // @ts-expect-error: unknown kind in the last part
    page.getElements("ul lli.a");
    // @ts-expect-error: a part without a kind
    page.getElements("ul .a");
    // @ts-expect-error: an empty class
    page.getElements("li.a.");
    // @ts-expect-error: the id comes first
    page.getElements("li.a#b");
    // @ts-expect-error: two spaces
    page.getElements("ul  li");
    // @ts-expect-error: no spaces around ">"
    page.getElements("ul>li");
    // @ts-expect-error: nothing after ">"
    page.getElements("ul > ");
    // @ts-expect-error: no space after the comma
    page.getElements("ul,li");
    // @ts-expect-error: unknown kind in the second selector
    page.getElements("ul, lli");
    // @ts-expect-error: nothing after the comma
    page.getElements("ul, ");
    // @ts-expect-error: several elements
    page.getElement("ul#a, ul#b");
    // @ts-expect-error: nothing in :not()
    page.getElements("li:not()");
    // @ts-expect-error: a kind in :not()
    page.getElements("li:not(b)");
    // @ts-expect-error: two classes in :not()
    page.getElements("li:not(.a.b)");
    // @ts-expect-error: a list in :not()
    page.getElements("li:not(.a, .b)");
    // @ts-expect-error: a class after :not()
    page.getElements("li:not(.a).b");
    // @ts-expect-error: no closing parenthesis
    page.getElements("li:not(.a");
    // @ts-expect-error: more than an id
    page.getElement("li#a:not(.b)");
    // @ts-expect-error: another pseudo-class
    page.getElements("li:is(.a)");
    // @ts-expect-error: a pseudo-class
    page.getElements("li:first-child");
    // @ts-expect-error: an attribute before a class
    page.getElements("li[title].a");
    // @ts-expect-error: no name
    page.getElements("li[]");
    // @ts-expect-error: no quotes
    page.getElements("li[title=a]");
    // @ts-expect-error: another operator
    page.getElements('li[title~="a"]');
    // @ts-expect-error: two operators
    page.getElements('li[title^$="a"]');
    // @ts-expect-error: an operator without a value
    page.getElements("li[title^]");
    // @ts-expect-error: no closing bracket
    page.getElements('li[title="a"');
    // @ts-expect-error: a backslash
    page.getElements('li[title="\\a"]');
    // @ts-expect-error: more than an id
    page.getElement("li#a[title]");
    // @ts-expect-error: a filter comes after a kind only
    page.getElements("li.a", { classNames: ["b"] });
    // @ts-expect-error: only true, or a text
    page.getElements("li", { attributes: { title: false } });
    // @ts-expect-error: one element has no filter
    page.getElement("li", { classNames: ["a"] });
    // @ts-expect-error: any string
    page.getElements(String(Math.random()));
    // @ts-expect-error: closest() takes a kind
    page.body.closest("ul#a");
    // @ts-expect-error: a list has no value
    expectTypeOf(page.getElement("ul#a").value);
  });
});

test("the kind gives the properties of an element", () => {
  check((page, manual) => {
    const [link] = page.getElements("a");
    expectTypeOf([link.href, link.target, link.rel, link.download]).toEqualTypeOf<string[]>();
    expectTypeOf(page.getElement("img#a").src).toEqualTypeOf<string>();
    expectTypeOf(page.getElement("label#a").htmlFor).toEqualTypeOf<string>();
    expectTypeOf(page.getElement("textarea#a").readOnly).toEqualTypeOf<boolean>();
    expectTypeOf(page.getElements("input, select")[0].required).toEqualTypeOf<boolean>();
    expectTypeOf(page.body.title).toEqualTypeOf<string>();
    expectTypeOf(manual.getElement("a#b").rel).toEqualTypeOf<string>();
    const field = page.getElement("input#a");
    expectTypeOf(field.min).toEqualTypeOf<InputLimit | undefined>();
    expectTypeOf(field.step).toEqualTypeOf<number | "any" | undefined>();
    expectTypeOf(field.type).toEqualTypeOf<InputType>();
    expectTypeOf(page.getElement("button#a").type).toEqualTypeOf<"submit" | "button" | "reset">();
    field.min = 18;
    field.max = "2030-01-31";
    field.autocomplete = "shipping work email";
    // @ts-expect-error: not a date of HTML
    field.max = "31/01/2030";
    // @ts-expect-error: a text, not a Date
    field.max = new Date();
    // @ts-expect-error: a number, not its text
    field.min = "18";
    // @ts-expect-error: a typo
    field.autocomplete = "emial";
    // @ts-expect-error: "checkbox" is a kind
    field.type = "checkbox";
    link.target = "help";
    // @ts-expect-error: a typo
    page.getElement("img#a").loading = "lasy";
    // @ts-expect-error: a typo
    page.body.dir = "left";
    expectTypeOf(page.getElement("form#a").noValidate).toEqualTypeOf<boolean>();
    expectTypeOf(page.getElements("details, dialog")[0].open).toEqualTypeOf<boolean>();
    expectTypeOf(page.getElements("audio, video")[0].loop).toEqualTypeOf<boolean>();
    expectTypeOf(page.createElement("video").poster).toEqualTypeOf<string>();
    const item = page.getElement("li#a");
    expectTypeOf(item.ariaExpanded).toEqualTypeOf<boolean>();
    expectTypeOf(item.ariaChecked).toEqualTypeOf<boolean | "mixed">();
    expectTypeOf(item.ariaLevel).toEqualTypeOf<number | undefined>();
    expectTypeOf(item.ariaLabel).toEqualTypeOf<string>();
    expectTypeOf(item.role).toEqualTypeOf<AriaRole | undefined>();
    item.role = "doc-chapter";
    // @ts-expect-error: a boolean, not the text of the attribute
    item.ariaExpanded = "true";
    // @ts-expect-error: a typo
    item.ariaSort = "ascendin";
    // @ts-expect-error: a typo
    item.role = "buton";
    // @ts-expect-error: a sound has no image
    page.createElement("audio").poster = "/a.png";
    // @ts-expect-error: a checkbox has no pattern
    page.getElement("checkbox#a").pattern = "a";
    // @ts-expect-error: a typo
    link.rell = "noopener";
    // @ts-expect-error: a list item has no address
    page.createElement("li").href = "/";
    // @ts-expect-error: a boolean
    page.getElement("input#a").required = "";
    // @ts-expect-error: a list has no placeholder
    page.getElement("select#a").placeholder = "a";
    // @ts-expect-error: a checkbox can't be read-only
    page.getElement("checkbox#a").readOnly = true;
    link.setAttribute("tooltip", "any name");
  });
});

test("elements of different kinds are different types", () => {
  expectTypeOf<IInputElement>().not.toExtend<IButtonElement>();
  expectTypeOf<IElement<"ul">>().not.toExtend<IElement<"li">>();
  expectTypeOf<IInputElement>().toExtend<IElement>();
  check((page) => {
    page.onChange(({ target }) => {
      expectTypeOf(target).toEqualTypeOf<AnyElement>();
      if (target.kind === "checkbox") expectTypeOf(target.checked).toEqualTypeOf<boolean>();
    });
  });
});

test("shortcuts have one spelling", () => {
  expectTypeOf<"ControlOrMeta+Alt+Shift+S">().toExtend<Shortcut>();
  expectTypeOf<"ArrowUp">().toExtend<Shortcut>();
  expectTypeOf<"Contol+S">().not.toExtend<Shortcut>();
  expectTypeOf<"Shift+Control+S">().not.toExtend<Shortcut>();
  expectTypeOf<"Control+">().not.toExtend<Shortcut>();
  expectTypeOf<"Control+s">().not.toExtend<Shortcut>();
  expectTypeOf<string>().not.toExtend<Shortcut>();
});

test("only manual elements have a user, with what their kind allows", () => {
  expectTypeOf<IManualWebPageProvider>().toExtend<IWebPageProvider>();
  expectTypeOf<IWebPageProvider>().not.toHaveProperty("user");
  expectTypeOf<IButtonElement>().not.toHaveProperty("user");
  check((page, manual) => {
    expectTypeOf(manual.user).toEqualTypeOf<IPageUser>();
    expectTypeOf(manual.body.user).toEqualTypeOf<IElementUser>();
    expectTypeOf(manual.getElement("input", { id: "a" }).user).toEqualTypeOf<ITextFieldUser>();
    expectTypeOf(manual.getElement("textarea", { id: "a" }).user).toEqualTypeOf<ITextFieldUser>();
    expectTypeOf(manual.createElement("select").user).toEqualTypeOf<ISelectUser>();
    expectTypeOf(manual.getElement("input", { id: "a" }).value).toEqualTypeOf<string>();
    const [item] = manual.getElement("ul", { id: "a" }).getElements("li");
    expectTypeOf(item.user).toEqualTypeOf<IElementUser>();
    expectTypeOf(item.closest("ul")?.user).toEqualTypeOf<IElementUser | undefined>();
    expectTypeOf(item).toExtend<IPointerEventReceiver>();
    // @ts-expect-error: nobody types in a button
    manual.createElement("button").user.type("a");
    // @ts-expect-error: the code has no user
    expectTypeOf(page.user);
    // @ts-expect-error: the native page has none either
    expectTypeOf(createWebPageProvider().asNative().create().user);
  });
});

test("a new version has the type of the old one", () => {
  check(() => {
    const page = createWebPageProvider().asNative().create();
    const list = page.getElement("ul#list");
    const preparing = list.prepareSwap((next) => {
      expectTypeOf(next).toEqualTypeOf(list);
    });
    expectTypeOf(preparing).resolves.toEqualTypeOf<IPreparedSwap<typeof list>>();
    expectTypeOf<IPreparedSwap<typeof list>["swap"]>().returns.toEqualTypeOf(list);
    void page.getElement("input#age[type='number']").prepareSwap(async (next) => {
      next.value = "3";
    });
    // @ts-expect-error: a list has no value
    void list.prepareSwap((next) => next.value);
    const manual = createDeterministic().asManual().create();
    void manual.getElement("input#name").prepareSwap((next) => next.user.type("a"));
    const input = manual.getElement("input#name");
    expectTypeOf(input.prepareSwap(() => {})).resolves.toEqualTypeOf<IPreparedSwap<typeof input>>();
  });
});

test("initial elements only take the options of their kind", () => {
  check(() => {
    createDeterministic().asManual((manual) =>
      manual.withInitialBody((body) =>
        body
          .withElement("input", { value: "a", disabled: true })
          .withElement("radio", { value: "a", checked: true })
          // @ts-expect-error: a list has no value
          .withElement("ul", { value: "a" })
          // @ts-expect-error: a page has only one body
          .withElement("body"),
      ),
    );
    // @ts-expect-error: unknown keyboard
    createDeterministic().asManual((manual) => manual.withKeyboard("Meta"));
    // @ts-expect-error: a mode comes first
    createDeterministic().create();
    // @ts-expect-error: a mode comes first
    createWebPageProvider().create();
  });
});
