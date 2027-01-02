import { expectTypeOf, test } from "vite-plus/test";
import {
  createWebPageProvider as createDeterministic,
  type ElementActor,
  type IActor,
  type IActionResult,
  type ILeavingResult,
  type Action,
  type IManualWebPageProvider,
  type PageActor,
} from "../src/deterministic.ts";
import {
  createWebPageProvider,
  type AnyElement,
  type AriaRole,
  type DateText,
  type ElementContent,
  type IContentBuilder,
  type InitialContent,
  type ElementDeclaration,
  type IKeyEvent,
  type IPageEvent,
  type IEventReceiver,
  type IPlainElement,
  type ISize,
  type IButtonElement,
  type ICheckboxElement,
  type IElement,
  type IListItemElement,
  type TextInputType,
  type IInputElement,
  type InputLimit,
  type PointerButton,
  type IPreparedSwap,
  type IWebPageProvider,
  type Shortcut,
} from "../src/index.ts";
import { setAttribute } from "./raw.ts";

// Never run: only TypeScript reads them.
const check = (
  _check: (page: IWebPageProvider, manual: IManualWebPageProvider) => void,
): void => {};

test("the kind gives the type of an element", () => {
  check((page) => {
    expectTypeOf(page.get("button#a")).toEqualTypeOf<IButtonElement>();
    expectTypeOf(page.get("input#a")).toEqualTypeOf<IInputElement<TextInputType>>();
    expectTypeOf(page.body.getAll("checkbox")).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(page.create("li")).toEqualTypeOf<IListItemElement>();
    expectTypeOf(page.body.closest("body")).toEqualTypeOf<IElement<"body"> | undefined>();
    // @ts-expect-error: the id is missing
    page.get("button");
    // @ts-expect-error: unknown kind
    page.body.getAll("buton");
    // @ts-expect-error: a page has only one body
    page.create("body");
    // @ts-expect-error: a button isn't checked
    expectTypeOf(page.get("button#a").checked);
    // @ts-expect-error: a text field isn't checked
    expectTypeOf(page.get("input#a").checked);
    // @ts-expect-error: a checkbox has no text value
    expectTypeOf(page.create("checkbox").value);
    // @ts-expect-error: it may be missing
    page.body
      .getAll("ul")
      .find(({ id }) => id === "a")
      .remove();
  });
});

test("the last part of a selector gives the type of an element", () => {
  check((page, manual) => {
    const id = String(Math.random());
    const isDone = Math.random() > 0.5;
    expectTypeOf(page.get("input#a")).toEqualTypeOf<IInputElement<TextInputType>>();
    expectTypeOf(page.get(`button#a-${id}`)).toEqualTypeOf<IButtonElement>();
    expectTypeOf(page.body.getAll("checkbox.a")).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(page.body.getAll("ul#a.b.c li > button")).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.body.getAll(`ul#a-${id} > li.b`)).toEqualTypeOf<
      readonly IListItemElement[]
    >();
    expectTypeOf(page.body.getAll("ul > li")).toEqualTypeOf<readonly IListItemElement[]>();
    expectTypeOf(page.body.getAll(isDone ? "li.done" : "li")).toEqualTypeOf<
      readonly IListItemElement[]
    >();
    expectTypeOf(page.body.getAll('input.a[required][title="a, b > ul"]')).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(page.body.getAll(`ul[title="${id}"] > button`)).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.body.getAll('button[a^="b"][c$="d"][e*="f"][g]')).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.body.getAll(`form[a*="${id}"] > input`)).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(
      page.body.getAll('ul:not(.a) > checkbox#a.b[c]:not(.d):not([e]):not([f*=") > li"])'),
    ).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(page.body.getAll(`button:not(.a-${id})`)).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.body.getAll("form > input, ul checkbox.a")).toEqualTypeOf<
      readonly (IInputElement | ICheckboxElement)[]
    >();
    expectTypeOf(
      page.body.getAll("checkbox", { classes: ["md:flex"], attributes: { a: true, b: id } }),
    ).toEqualTypeOf<readonly ICheckboxElement[]>();
    expectTypeOf(manual.body.getAll("select", { classes: ["a"] })[0].actor).toEqualTypeOf<
      ElementActor<"select">
    >();
    for (const field of manual.body.getAll("input, select")) {
      if (field.kind === "select") field.actor.perform({ action: "selectOption", with: "a" });
      else field.actor.perform({ action: "type", with: "a" });
      field.actor.perform([{ action: "click" }, { action: "press", with: "Enter" }]);
      // @ts-expect-error: only one of them has it
      field.actor.perform({ action: "type", with: "a" });
    }
    expectTypeOf(manual.get("input#a").actor).toEqualTypeOf<ElementActor<"input">>();
    expectTypeOf(manual.body.getAll("form select.a")[0].actor).toEqualTypeOf<
      ElementActor<"select">
    >();
    expectTypeOf(manual.body.getAll("form > input")[0].actor).toEqualTypeOf<
      ElementActor<"input">
    >();
  });
});

test("a selector gives the type of an input", () => {
  check((page, manual) => {
    const id = String(Math.random());
    const age = page.get("input#age[type='number']");
    expectTypeOf(age).toEqualTypeOf<IInputElement<"number">>();
    expectTypeOf(age).toExtend<IInputElement>();
    expectTypeOf(age.min).toEqualTypeOf<number | undefined>();
    expectTypeOf(age.type).toEqualTypeOf<"number">();
    expectTypeOf(page.get('input#a[type="range"]').max).toEqualTypeOf<number | undefined>();
    const day = page.get(`input#a-${id}[type='date']`);
    expectTypeOf(day.min).toEqualTypeOf<DateText | undefined>();
    day.min = "2030-01-31";
    // @ts-expect-error: a month
    day.min = "2030-01";
    // @ts-expect-error: a number
    day.min = 18;
    // @ts-expect-error: a date
    age.min = "2030-01-31";
    expectTypeOf(page.body.getAll("form input.a[required][type='month']")).toEqualTypeOf<
      readonly IInputElement<"month">[]
    >();
    expectTypeOf(page.body.getAll("input[type='week'], input[type='time'], ul")).toEqualTypeOf<
      readonly (IInputElement<"week"> | IInputElement<"time"> | IElement<"ul">)[]
    >();
    expectTypeOf(page.body.getAll("input:not([type='date'])")).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(page.body.getAll("input[type^='date']")).toEqualTypeOf<readonly IInputElement[]>();
    expectTypeOf(page.body.getAll("input[type='other']")).toEqualTypeOf<readonly IInputElement[]>();
    expectTypeOf(page.body.getAll("form[a='input[type=\"date\"]'] > input")).toEqualTypeOf<
      readonly IInputElement[]
    >();
    expectTypeOf(page.body.getAll("button[type='reset']")).toEqualTypeOf<
      readonly IButtonElement[]
    >();
    expectTypeOf(page.create("input[type='datetime-local']")).toEqualTypeOf<
      IInputElement<"datetime-local">
    >();
    expectTypeOf(page.create('input[type="date"]').max).toEqualTypeOf<DateText | undefined>();
    expectTypeOf(manual.get("input#a[type='number']").actor).toEqualTypeOf<ElementActor<"input">>();
    expectTypeOf(manual.get("input#a[type='number']").min).toEqualTypeOf<number | undefined>();
    expectTypeOf(manual.create("input[type='number']").min).toEqualTypeOf<number | undefined>();
    createDeterministic().asManual((options) =>
      options.withInitialBody((body) =>
        body
          .with("input[type='number']", { id: "age", value: 18 })
          // @ts-expect-error: an unknown type
          .with("input[type='nomber']"),
      ),
    );
    // @ts-expect-error: an unknown type
    page.get("input#a[type='nomber']");
    // @ts-expect-error: two different quotes
    page.get("input#a[type='number\"]");
    // @ts-expect-error: the id is missing
    page.get("input[type='number']");
    // @ts-expect-error: only the type
    page.get("input#a[name='b']");
    // @ts-expect-error: only for an input
    page.get("button#a[type='reset']");
    // @ts-expect-error: "checkbox" is a kind
    page.get("input#a[type='checkbox']");
    // @ts-expect-error: "checkbox" is a kind
    page.body.getAll("form input[type='checkbox']");
    // @ts-expect-error: "radio" is a kind
    page.create("input[type='radio']");
    // @ts-expect-error: only the type
    page.create("input#a[type='number']");
    // @ts-expect-error: two different quotes
    page.body.getAll("input[title='a\"]");
  });
});

test("a selector with a mistake doesn't compile", () => {
  check((page) => {
    // @ts-expect-error: unknown kind
    page.get("inputt#a");
    // @ts-expect-error: no id
    page.get("input.a");
    // @ts-expect-error: more than an id
    page.get("input#a.b");
    // @ts-expect-error: more than one element
    page.get("form input#a");
    // @ts-expect-error: the id is empty
    page.get("input#");
    // @ts-expect-error: an id of CSS doesn't start with a digit
    page.get("input#1");
    // @ts-expect-error: unknown kind in the first part
    page.body.getAll("uul > li");
    // @ts-expect-error: unknown kind in the last part
    page.body.getAll("ul lli.a");
    // @ts-expect-error: a part without a kind
    page.body.getAll("ul .a");
    // @ts-expect-error: an empty class
    page.body.getAll("li.a.");
    // @ts-expect-error: the id comes first
    page.body.getAll("li.a#b");
    // @ts-expect-error: two spaces
    page.body.getAll("ul  li");
    // @ts-expect-error: no spaces around ">"
    page.body.getAll("ul>li");
    // @ts-expect-error: nothing after ">"
    page.body.getAll("ul > ");
    // @ts-expect-error: no space after the comma
    page.body.getAll("ul,li");
    // @ts-expect-error: unknown kind in the second selector
    page.body.getAll("ul, lli");
    // @ts-expect-error: nothing after the comma
    page.body.getAll("ul, ");
    // @ts-expect-error: several elements
    page.get("ul#a, ul#b");
    // @ts-expect-error: nothing in :not()
    page.body.getAll("li:not()");
    // @ts-expect-error: a kind in :not()
    page.body.getAll("li:not(b)");
    // @ts-expect-error: two classes in :not()
    page.body.getAll("li:not(.a.b)");
    // @ts-expect-error: a list in :not()
    page.body.getAll("li:not(.a, .b)");
    // @ts-expect-error: a class after :not()
    page.body.getAll("li:not(.a).b");
    // @ts-expect-error: no closing parenthesis
    page.body.getAll("li:not(.a");
    // @ts-expect-error: more than an id
    page.get("li#a:not(.b)");
    // @ts-expect-error: another pseudo-class
    page.body.getAll("li:is(.a)");
    // @ts-expect-error: a pseudo-class
    page.body.getAll("li:first-child");
    // @ts-expect-error: an attribute before a class
    page.body.getAll("li[title].a");
    // @ts-expect-error: no name
    page.body.getAll("li[]");
    // @ts-expect-error: no quotes
    page.body.getAll("li[title=a]");
    // @ts-expect-error: another operator
    page.body.getAll('li[title~="a"]');
    // @ts-expect-error: two operators
    page.body.getAll('li[title^$="a"]');
    // @ts-expect-error: an operator without a value
    page.body.getAll("li[title^]");
    // @ts-expect-error: no closing bracket
    page.body.getAll('li[title="a"');
    // @ts-expect-error: a backslash
    page.body.getAll('li[title="\\a"]');
    // @ts-expect-error: more than an id
    page.get("li#a[title]");
    // @ts-expect-error: a filter comes after a kind only
    page.body.getAll("li.a", { classes: ["b"] });
    // @ts-expect-error: only true, or a text
    page.body.getAll("li", { attributes: { title: false } });
    // @ts-expect-error: one element has no filter
    page.get("li", { classes: ["a"] });
    // @ts-expect-error: any string
    page.body.getAll(String(Math.random()));
    // @ts-expect-error: closest() takes a kind
    page.body.closest("ul#a");
    // @ts-expect-error: a list has no value
    expectTypeOf(page.get("ul#a").value);
  });
});

test("the kind gives the properties of an element", () => {
  check((page, manual) => {
    const [link] = page.body.getAll("a");
    expectTypeOf([link.href, link.target, link.rel, link.download]).toEqualTypeOf<string[]>();
    expectTypeOf(page.get("img#a").src).toEqualTypeOf<string>();
    expectTypeOf(page.get("label#a").htmlFor).toEqualTypeOf<string>();
    expectTypeOf(page.get("textarea#a").readOnly).toEqualTypeOf<boolean>();
    expectTypeOf(page.body.getAll("input, select")[0].required).toEqualTypeOf<boolean>();
    expectTypeOf(page.body.title).toEqualTypeOf<string>();
    expectTypeOf(manual.get("a#b").rel).toEqualTypeOf<string>();
    const field = page.get("input#a");
    expectTypeOf(field.min).toEqualTypeOf<InputLimit | undefined>();
    expectTypeOf(field.step).toEqualTypeOf<number | "any" | undefined>();
    expectTypeOf(field.type).toEqualTypeOf<TextInputType>();
    expectTypeOf(page.get("button#a").type).toEqualTypeOf<"submit" | "button" | "reset">();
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
    page.get("img#a").loading = "lasy";
    // @ts-expect-error: a typo
    page.body.dir = "left";
    expectTypeOf(page.get("form#a").noValidate).toEqualTypeOf<boolean>();
    expectTypeOf(page.body.getAll("details, dialog")[0].open).toEqualTypeOf<boolean>();
    expectTypeOf(page.body.getAll("audio, video")[0].loop).toEqualTypeOf<boolean>();
    expectTypeOf(page.create("video").poster).toEqualTypeOf<string>();
    const item = page.get("li#a");
    expectTypeOf(item.aria.expanded).toEqualTypeOf<boolean>();
    expectTypeOf(item.aria.checked).toEqualTypeOf<boolean | "mixed">();
    expectTypeOf(item.aria.level).toEqualTypeOf<number | undefined>();
    expectTypeOf(item.aria.label).toEqualTypeOf<string>();
    expectTypeOf(item.aria.role).toEqualTypeOf<AriaRole | undefined>();
    item.aria.role = "doc-chapter";
    // @ts-expect-error: a boolean, not the text of the attribute
    item.aria.expanded = "true";
    // @ts-expect-error: a typo
    item.aria.sort = "ascendin";
    // @ts-expect-error: a typo
    item.aria.role = "buton";
    // @ts-expect-error: a sound has no image
    page.create("audio").poster = "/a.png";
    // @ts-expect-error: a checkbox has no pattern
    page.get("checkbox#a").pattern = "a";
    // @ts-expect-error: a typo
    link.rell = "noopener";
    // @ts-expect-error: a list item has no address
    page.create("li").href = "/";
    // @ts-expect-error: a boolean
    page.get("input#a").required = "";
    // @ts-expect-error: a list has no placeholder
    page.get("select#a").placeholder = "a";
    // @ts-expect-error: a checkbox can't be read-only
    page.get("checkbox#a").readOnly = true;
    setAttribute(link, "tooltip", "any name");
  });
});

test("elements of different kinds are different types", () => {
  expectTypeOf<IInputElement>().not.toExtend<IButtonElement>();
  expectTypeOf<IElement<"ul">>().not.toExtend<IElement<"li">>();
  expectTypeOf<IInputElement>().toExtend<IElement>();
  check((page) => {
    page.body.on({
      event: "valueChanged",
      do: ({ triggeringElement }) => {
        expectTypeOf(triggeringElement).toEqualTypeOf<AnyElement>();
        if (triggeringElement.kind === "checkbox")
          expectTypeOf(triggeringElement.checked).toEqualTypeOf<boolean>();
      },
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

test("only manual elements have an actor, with what their kind allows", () => {
  expectTypeOf<IManualWebPageProvider>().toExtend<IWebPageProvider>();
  expectTypeOf<IWebPageProvider>().not.toHaveProperty("actor");
  expectTypeOf<IButtonElement>().not.toHaveProperty("actor");
  check((page, manual) => {
    expectTypeOf(manual.actor).toEqualTypeOf<PageActor>();
    expectTypeOf(manual.body.actor).toEqualTypeOf<ElementActor<"li">>();
    expectTypeOf(manual.get("input#a").actor).toEqualTypeOf<ElementActor<"input">>();
    expectTypeOf(manual.get("textarea#a").actor).toEqualTypeOf<ElementActor<"input">>();
    expectTypeOf(manual.create("select").actor).toEqualTypeOf<ElementActor<"select">>();
    expectTypeOf(manual.get("input#a").value).toEqualTypeOf<string>();
    const [item] = manual.get("ul#a").getAll("li");
    expectTypeOf(item.actor).toEqualTypeOf<ElementActor<"li">>();
    expectTypeOf(item.closest("ul")?.actor).toEqualTypeOf<ElementActor<"li"> | undefined>();
    expectTypeOf(item).toExtend<IEventReceiver<"click" | "pointerDown">>();
    // @ts-expect-error: nobody types in a button
    manual.create("button").actor.perform({ action: "type", with: "a" });
    // @ts-expect-error: the code has no actor
    expectTypeOf(page.actor);
    // @ts-expect-error: the native page has none either
    expectTypeOf(createWebPageProvider().asNative().create().actor);
  });
});

test("a new version has the type of the old one", () => {
  check(() => {
    const page = createWebPageProvider().asNative().create();
    const list = page.get("ul#list");
    const preparing = list.prepareSwap((next) => {
      expectTypeOf(next).toEqualTypeOf(list);
    });
    expectTypeOf(preparing).resolves.toEqualTypeOf<IPreparedSwap<typeof list>>();
    expectTypeOf<IPreparedSwap<typeof list>["swap"]>().returns.toEqualTypeOf(list);
    void page.get("input#age[type='number']").prepareSwap(async (next) => {
      next.value = 3;
    });
    // @ts-expect-error: a list has no value
    void list.prepareSwap((next) => next.value);
    const manual = createDeterministic().asManual().create();
    void manual
      .get("input#name")
      .prepareSwap((next) => next.actor.perform({ action: "type", with: "a" }));
    const input = manual.get("input#name");
    expectTypeOf(input.prepareSwap(() => {})).resolves.toEqualTypeOf<IPreparedSwap<typeof input>>();
  });
});

test("initial elements only take the options of their kind", () => {
  check(() => {
    createDeterministic().asManual((manual) =>
      manual.withInitialBody((body) =>
        body
          .with("input", { value: "a", disabled: true })
          .with("radio", { value: "a", checked: true })
          // @ts-expect-error: a list has no value
          .with("ul", { value: "a" })
          // @ts-expect-error: a page has only one body
          .with("body"),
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

test("both modes take the same initial body", () => {
  check((page) => {
    const content = [
      {
        kind: "button",
        content: ["Add"],
        on: [{ event: "click", do: ({ listenedElement }) => listenedElement.focus() }],
      },
      "text",
      undefined,
    ] satisfies InitialContent[];
    const native = createWebPageProvider().asNative((one) => one.withInitialBody(content));
    expectTypeOf(native.create()).toEqualTypeOf<IWebPageProvider>();
    createDeterministic().asManual((manual) => manual.withInitialBody(content));
    const fill = (body: IContentBuilder): void => {
      body.with("button", (button) =>
        button.on({
          event: "click",
          do: ({ listenedElement }) =>
            expectTypeOf(listenedElement).toEqualTypeOf<IButtonElement>(),
        }),
      );
    };
    createWebPageProvider().asNative((one) => one.withInitialBody(fill));
    createDeterministic().asManual((manual) => manual.withInitialBody(fill));
    // @ts-expect-error: an element that exists belongs to a page
    createWebPageProvider().asNative((one) => one.withInitialBody([page.create("li")]));
    // @ts-expect-error: only a manual page has a keyboard
    createWebPageProvider().asNative((one) => one.withKeyboard("mac"));
  });
});

test("new elements are typed at every level", () => {
  check((page) => {
    const task = { id: 3, name: "x" };
    const save = () => {};
    const items = page.get("ul#items");
    const li = items.content.add("li", { class: "task", "data-task": task.id }, (li) =>
      li
        .withAttribute("hidden")
        .withAttribute("data-x", "1")
        .with("label", (l) => l.with("checkbox").withText(task.name))
        .with("button", { type: "button" }, (b) =>
          b
            .withText("Remove")
            .withAttribute("disabled")
            .on({
              event: "click",
              do: ({ listenedElement, triggeringElement, button }) => {
                expectTypeOf(listenedElement).toEqualTypeOf<IButtonElement>();
                triggeringElement.remove();
                expectTypeOf(button).toEqualTypeOf<PointerButton | undefined>();
              },
            }),
        )
        .with([{ kind: "hr" }]),
    );
    li.value = 3;
    li.aria.expanded = undefined;
    expectTypeOf(li.aria.expanded).toEqualTypeOf<boolean>();
    const toItem = (t: typeof task): ElementDeclaration => ({
      kind: "li",
      attributes: { hidden: true, "data-task": t.id, "aria-expanded": false, style: "x" },
      content: [
        {
          kind: "label",
          content: [
            {
              kind: "checkbox",
              on: [
                {
                  event: "valueChanged",
                  do: ({ listenedElement, checked }) => {
                    expectTypeOf(checked).toEqualTypeOf<boolean>();
                    listenedElement.checked = checked;
                  },
                },
              ],
            },
            t.name,
          ],
        },
        {
          kind: "button",
          attributes: { type: "button" },
          content: ["Remove"],
          on: [
            {
              event: "click",
              do: ({ listenedElement }) => {
                expectTypeOf(listenedElement).toEqualTypeOf<IButtonElement>();
              },
            },
          ],
        },
      ],
    });
    items.content.add([task].map(toItem));
    items.content.replaceWith([
      li,
      undefined,
      "text",
      {
        kind: "input",
        on: [
          { event: "keyDown", key: "Enter", do: (ev) => ev.key.length },
          { event: "keyDown", key: "ControlOrMeta+S", do: save },
          undefined,
        ],
      },
    ]);
    const number = page.create({
      kind: "input[type='number']",
      attributes: { max: 10, value: 3 },
      on: [
        {
          event: "valueChanging",
          do: ({ value }) => {
            expectTypeOf(value).toEqualTypeOf<number | undefined>();
          },
        },
      ],
    });
    expectTypeOf(number).toEqualTypeOf<IInputElement<"number">>();
    page.get("input#name").value.trim();
    page.create("input", { type: "email" }).value.trim();
    const [any] = page.body.getAll("input");
    expectTypeOf(any.value).toEqualTypeOf<string | number | undefined>();
    page.body.on({
      event: "click",
      where: "button.primary",
      do: ({ listenedElement }) => {
        expectTypeOf(listenedElement).toEqualTypeOf<IButtonElement>();
      },
    });
    page.body.on({
      event: "click",
      do: ({ listenedElement, triggeringElement }) => {
        expectTypeOf(listenedElement).toEqualTypeOf<IPlainElement<"body">>();
        expectTypeOf(triggeringElement).toEqualTypeOf<AnyElement>();
      },
    });
    page.get("input#a").on({
      event: "valueChanged",
      do: ({ value, listenedElement }) => {
        value.trim();
        expectTypeOf(listenedElement.value).toEqualTypeOf<string>();
      },
    });
    page.body.on({ event: "keyDown", key: "ControlOrMeta+S", do: (ev) => ev.skipBrowserAction() });
    page.body.on({
      event: "keyDown",
      where: "input",
      key: "Enter",
      do: ({ listenedElement }) => listenedElement.value,
    });
    page.body.on({ event: "keyDown", where: "input", do: ({ key }) => key });
    page.body.on({
      event: "openChanged",
      where: "details",
      do: ({ open, listenedElement }) => {
        listenedElement.open = !open;
      },
    });
    page.get("details#a").on({ event: "openChanged", do: ({ open }) => open });
    page.body.on({
      event: "focused",
      where: "input, select",
      do: ({ listenedElement }) => listenedElement.name,
    });
    page.body.on({ event: "keyUp", key: "Space", do: ({ modifiers }) => modifiers.shift });
    page.body.on({
      event: "sizeChanged",
      do: ({ size }) => expectTypeOf(size).toEqualTypeOf<ISize>(),
    });
    page.get("canvas#a").on({
      event: "sizeChanged",
      do: ({ listenedElement, size }) => {
        listenedElement.width = size.width;
      },
    });
    page.body.on({
      event: "visibilityChanged",
      do: ({ visible }) => expectTypeOf(visible).toEqualTypeOf<boolean>(),
    });
    page.body.on({
      event: "selectionChanged",
      do: ({ text, triggeringElement }) => {
        expectTypeOf(text).toEqualTypeOf<string>();
        expectTypeOf(triggeringElement).toEqualTypeOf<AnyElement>();
      },
    });
    page.get("img#a").on({ event: "loaded", do: ({ listenedElement }) => listenedElement.src });
    page.body.on({
      event: "loadFailed",
      where: "img, video",
      do: ({ listenedElement }) => listenedElement.src,
    });
    page.on({ event: "leaving", do: (ev) => ev.askToConfirm() });
    page.create("details", (d) =>
      d
        .on({ event: "openChanged", do: ({ listenedElement }) => listenedElement.open })
        .with("summary")
        .on({ event: "click", do: save }),
    );
    const h = (ev: IKeyEvent): void => {
      expectTypeOf(ev.key).toEqualTypeOf<string>();
    };
    page.body.on({ event: "keyDown", do: h });
    page.get("input#a").on({ event: "keyDown", do: h });
    const draw = (c: IEventReceiver<"pointerDown" | "pointerMove">): void => {
      c.on({ event: "pointerDown", do: ({ position: { x } }) => x });
      // @ts-expect-error: it didn't ask for this one
      c.on({ event: "click", do: () => {} });
    };
    draw(page.get("canvas#a"));
    draw(page.body);
    const watch = (c: IEventReceiver<"openChanged">): void => {
      c.on({ event: "openChanged", do: ({ open }) => open });
    };
    watch(page.get("details#a"));
    // @ts-expect-error: only a details opens
    watch(li);
    const all = (c: IEventReceiver): void => {
      c.on({ event: "click", do: () => {} });
    };
    all(page.body);
    all(li);
    expectTypeOf(li).toExtend<IElement>();
    expectTypeOf(li).toExtend<AnyElement>();
    expectTypeOf(number).toExtend<IInputElement>();
    expectTypeOf(items).toExtend<IElement<"ul">>();
    li.style.set({ "background-color": "red", "--x": "1" });
    li.attributes.set({ "data-x": 1 });
    li.addSiblingAt("next", "li").addSiblingAt(2, ["x"]);
    li.matches("li.done");
    li.getAll("b", { level: "children" });
    li.getAll("b, i", { level: "children" });
    items.content.add([page.create("li"), "x"] satisfies ElementContent[]);
    const f = (_event: IPageEvent): void => {};
    page.body.on({ event: "click", do: f });
    page.create("a", { href: "/", target: "_blank", colspan: undefined } as never);
    page.create("td", { colspan: 2, "aria-labelledby": "a", role: "cell" });
  });
});

test("an actor takes the actions of its place, one or several", () => {
  check((_, page) => {
    const { actor } = page.get("input#a");
    expectTypeOf(actor.perform({ action: "click" })).toEqualTypeOf<IActionResult>();
    expectTypeOf(actor.perform({ action: "type", with: "a" })).toEqualTypeOf<undefined>();
    expectTypeOf(page.actor.perform({ action: "leave" })).toEqualTypeOf<ILeavingResult>();
    expectTypeOf(
      actor.perform([
        { action: "type", with: "a" },
        { action: "press", with: "Enter" },
      ]),
    ).toEqualTypeOf<readonly [undefined, IActionResult]>();
    const steps: readonly Action<"click" | "selectText">[] = [{ action: "click" }];
    expectTypeOf(actor.perform(steps)).toEqualTypeOf<readonly (IActionResult | undefined)[]>();
    const typeIn = (field: { readonly actor: IActor<"type"> }): void => {
      field.actor.perform({ action: "type", with: "a" });
    };
    typeIn(page.get("textarea#a"));
    // @ts-expect-error: nobody types in a button
    typeIn(page.get("button#a"));
    // @ts-expect-error: what to type is missing
    actor.perform({ action: "type" });
    // @ts-expect-error: a text, not a number
    actor.perform({ action: "type", with: 1 });
    // @ts-expect-error: a click is not about a text
    actor.perform({ action: "click", with: "a" });
    // @ts-expect-error: "modifers" is a typo
    actor.perform({ action: "click", with: { position: { x: 1 }, modifers: {} } });
    // @ts-expect-error: not in a list either
    actor.perform([{ action: "click", with: { position: { x: 1 }, modifers: {} } }]);
    // @ts-expect-error: only the page is hidden
    actor.perform([{ action: "click" }, { action: "hide" }]);
    // @ts-expect-error: nothing goes with it
    page.actor.perform({ action: "hide", with: 1 });
    // @ts-expect-error: nobody clicks on the whole page
    page.actor.perform({ action: "click" });
  });
});

test("the elements of a manual page have an actor, new ones too", () => {
  check((_, page) => {
    expectTypeOf(page).toExtend<IWebPageProvider>();
    page.actor.perform({
      action: "pointerUp",
      with: { button: "extra", buttonNumber: 4, modifiers: { shift: true } },
    });
    page.actor.perform({ action: "pointerUp", with: { button: "middle" } });
    // @ts-expect-error: which one?
    page.actor.perform({ action: "pointerUp", with: { button: "extra" } });
    const li = page.body.content.add("li");
    expectTypeOf(li.actor).toEqualTypeOf<ElementActor<"li">>();
    li.value = 3;
    const i = page.get("input#a");
    expectTypeOf(i.actor).toEqualTypeOf<ElementActor<"input">>();
    i.value.trim();
    i.actor.perform({ action: "type", with: "a" });
    const n = page.get("input#a[type='number']");
    n.value = 3;
    n.actor.perform({ action: "type", with: "x" });
    expectTypeOf(page.body.getAll("form select.a")[0].actor).toEqualTypeOf<
      ElementActor<"select">
    >();
    page.actor.perform({ action: "resize", with: { width: 400, height: 800 } });
    page.actor.perform({ action: "leave" }).isConfirmationAsked satisfies boolean;
    page.get("img#a").actor.perform({ action: "load" });
    page.get("img#a").actor.perform({ action: "failToLoad" });
    page.get("video#a").actor.perform({ action: "failToLoad" });
    // @ts-expect-error: the browser never says it for a video
    page.get("video#a").actor.perform({ action: "load" });
    // @ts-expect-error: a list loads nothing
    li.actor.perform({ action: "load" });
    page.body.closest("ul")?.actor.perform({ action: "click" });
    page.body.getAll("ul > li")[0].getAll("b")[0].actor.perform({ action: "click" });
    for (const x of page.body.getAll("input, select")) {
      if (x.kind === "select") x.actor.perform({ action: "selectOption", with: "a" });
      else x.actor.perform({ action: "type", with: "b" });
    }
    page.body.content.getAll()[0].actor.perform({ action: "click" });
    page.create({ kind: "li", content: [page.create("b")] }).actor.perform({ action: "click" });
    page.body.addSiblingAt("next", "p").actor.perform({ action: "click" });
    void li
      .prepareSwap((next) => void next.actor.perform({ action: "click" }))
      .then((s) => s.swap().actor.perform({ action: "click" }));
    expectTypeOf(i).toExtend<IInputElement>();
    expectTypeOf(li).toExtend<IElement>();
    li.on({
      event: "click",
      do: ({ listenedElement }) => listenedElement.actor.perform({ action: "click" }),
    });
    page.body.on({
      event: "click",
      where: "li",
      do: ({ listenedElement }) => listenedElement.actor.perform({ action: "click" }),
    });
  });
});

test("a mistake in a new element, an event or a facet doesn't compile", () => {
  check((page) => {
    const c = page.body.content;
    // @ts-expect-error: a typo in an attribute
    c.add("li", { hrf: "x" });
    // @ts-expect-error: unknown kind
    c.add("lii");
    // @ts-expect-error: unknown ARIA attribute
    c.add("li", { "aria-expandd": true });
    // @ts-expect-error: unknown ARIA attribute
    c.add("li", (li) => li.withAttribute("aria-expandd", true));
    // @ts-expect-error: a title needs its text
    c.add("li", (li) => li.withAttribute("title"));
    // @ts-expect-error: events have our names
    c.add([{ kind: "li", content: [{ kind: "b", content: [{ kind: "i", onclick: () => {} }] }] }]);
    // @ts-expect-error: a typo, deeper
    c.add([{ kind: "li", content: [{ kind: "b", attributes: { hiden: true } }] }]);
    // @ts-expect-error: nothing goes in a line break
    c.add([{ kind: "br", content: ["x"] }]);
    // @ts-expect-error: nothing goes in a line break
    c.add("br", (br) => br.withText("x"));
    // @ts-expect-error: only a details opens
    c.add([{ kind: "li", on: [{ event: "openChanged", do: () => {} }] }]);
    // @ts-expect-error: a selector needs what it finds later, so not here
    c.add([{ kind: "ul", on: [{ event: "click", where: "li", do: () => {} }] }]);
    // @ts-expect-error: a click has no key
    c.add([{ kind: "li", on: [{ event: "click", key: "S", do: () => {} }] }]);
    // @ts-expect-error: a click has no key
    page.body.on({ event: "click", key: "S", do: () => {} });
    // @ts-expect-error: a key that goes up is alone
    page.body.on({ event: "keyUp", key: "Control+S", do: () => {} });
    // @ts-expect-error: nor has its event
    page.body.on({ event: "click", do: ({ key }) => key });
    // @ts-expect-error: the browser has already written it
    page.body.on({ event: "valueChanging", do: (ev) => ev.skipBrowserAction() });
    page.body.on({ event: "valueChanging", do: (ev) => ev.stopPropagation() });
    // @ts-expect-error: it goes to no parent
    page.get("input#a").on({ event: "focused", do: (ev) => ev.stopPropagation() });
    // @ts-expect-error: nor does this one
    page.get("li#a").on({ event: "pointerEnter", do: (ev) => ev.stopPropagation() });
    // @ts-expect-error: there is nothing to skip
    page.get("img#a").on({ event: "loaded", do: (ev) => ev.skipBrowserAction() });
    // @ts-expect-error: unknown event
    page.body.on({ event: "onClick", do: () => {} });
    // @ts-expect-error: a button loads nothing
    page.get("button#a").on({ event: "loaded", do: () => {} });
    // @ts-expect-error: nor does a list
    page.body.on({ event: "loaded", where: "img, ul", do: () => {} });
    // @ts-expect-error: the browser never says it for an iframe
    page.get("iframe#a").on({ event: "loadFailed", do: () => {} });
    // @ts-expect-error: only on the element itself
    page.body.on({ event: "sizeChanged", where: "li", do: () => {} });
    // @ts-expect-error: it is about the page
    page.get("li#a").on({ event: "selectionChanged", do: () => {} });
    // @ts-expect-error: the page itself can only be left
    page.on({ event: "click", do: () => {} });
    // @ts-expect-error: the body has it
    page.getAll("li");
    // @ts-expect-error: only a details opens
    page.body.on({ event: "openChanged", where: "li", do: () => {} });
    // @ts-expect-error: say it with the kind
    page.create("input", { type: "number" });
    // @ts-expect-error: say it with the kind
    page.create("input", { type: "checkbox" });
    // @ts-expect-error: unknown style
    page.body.style.set({ backgroundcolor: "x" });
    // @ts-expect-error: it has a property
    page.body.attributes.set({ href: "x" });
    // @ts-expect-error: it has a property
    page.body.attributes.get("aria-label");
    // @ts-expect-error: the place is "previous"
    page.body.addSiblingAt("before", "li");
    // @ts-expect-error: unknown key
    page.body.on({ event: "keyDown", key: "Contol+S", do: () => {} });
    // @ts-expect-error: unknown kind
    page.body.on({ event: "click", where: "buton", do: () => {} });
    // @ts-expect-error: unknown level
    page.get("ul#a").getAll("li", { level: "child" });
    // @ts-expect-error: a page has only one body
    c.add("body");
    // @ts-expect-error: a list has undefined, not null
    c.add([page.body, null]);
  });
});
