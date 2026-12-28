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
  type IButtonElement,
  type ICheckboxElement,
  type IElement,
  type IInputElement,
  type IPointerEventReceiver,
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
    // @ts-expect-error: a button has no value
    expectTypeOf(page.getElement("button", { id: "a" }).value);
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
