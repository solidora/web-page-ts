# @solidora/web-page-addon-compat

[![npm](https://img.shields.io/npm/v/@solidora%2Fweb-page-addon-compat.svg?cacheSeconds=43200)](https://npmx.dev/package/@solidora/web-page-addon-compat)
[![jsr](https://img.shields.io/jsr/v/@solidora/web-page-addon-compat?cacheSeconds=43200)](https://jsr.io/@solidora/web-page-addon-compat)
[![license](https://img.shields.io/npm/l/@solidora/web-page-addon-compat?cacheSeconds=43200)](https://github.com/solidora/web-page-ts/blob/main/LICENSE)

<p align="center">
  <a href="https://solidora.github.io"><img alt="Solidora" src="https://solidora.github.io/solidora-mark.svg" height="128"></a>
</p>

The compatibility addon of [`@solidora/web-page`](https://npmx.dev/package/@solidora/web-page): `page.compat.document` is a `document` with the DOM's own names and types.  
Use it to move existing code to an injected page: put `page.compat.` before `document`, and the rest stays as it is.

It works through `@solidora/web-page` in both modes. In production, the elements and the events that it gives are the browser's own: `instanceof HTMLElement` is true, and other libraries take them. In tests, they are in memory.

> [!NOTE]
> @solidora/web-page-addon-compat is a **work in progress**, as `@solidora/web-page` is!
> In its current state, it has the most common [members of the DOM](#what-it-has), and each release adds more.

## Install

```bash
npm install @solidora/web-page @solidora/web-page-addon-compat
```

## Usage

```typescript
// PROD: the page of the browser
import { createWebPageProvider, type IWebPageProvider } from "@solidora/web-page";
import { addon, type WithCompatApi } from "@solidora/web-page-addon-compat";

class TaskList {
  constructor({ compat: { document } }: IWebPageProvider & WithCompatApi) {
    const name = document.querySelector<HTMLInputElement>("#name")!;
    const tasks = document.getElementById("tasks")!;

    document.querySelector("#add")!.addEventListener("click", (event) => {
      event.preventDefault();
      const task = document.createElement("li");
      task.textContent = name.value;
      tasks.appendChild(task);
    });
  }
}

new TaskList(createWebPageProvider().use(addon()).asNative().create());
```

```typescript
// TEST: a page in memory
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { addon } from "@solidora/web-page-addon-compat/deterministic";

it("adds a task", () => {
  const page = createWebPageProvider()
    .use(addon())
    .asManual((manual) =>
      manual.withInitialBody((body) =>
        body
          .with("input", { id: "name" })
          .with("button", { id: "add" })
          .with("ul", { id: "tasks" }),
      ),
    )
    .create();
  new TaskList(page);

  page.get("input#name").actor.perform({ action: "type", with: "Call Ada" });
  page.get("button#add").actor.perform({ action: "click" });

  expect(page.body.getAll("ul#tasks > li")[0].content.text).toBe("Call Ada");
});
```

Both APIs work on the same page, so you can move your code to the main one step by step.

Each entry point is for its own mode, and `use()` doesn't take the other one:

- `@solidora/web-page-addon-compat`, for a native page.
- `@solidora/web-page-addon-compat/deterministic`, for a manual page, in tests.

The types are TypeScript's own ones: your `tsconfig.json`, or `deno.json`, needs `"dom"` in its `lib`, as code that uses the DOM usually has.

## What it has

The first two lines are what `page.compat.document` has, in both modes. The others are what elements and events have in tests. In production, they have everything, since they are the browser's own.

| On                        | Members                                                                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The document              | `body`, `activeElement`, `createElement`, `getElementById`                                                                                                                                                                      |
| The document and elements | `querySelector`, `querySelectorAll`, `getElementsByTagName`, `getElementsByClassName`, `addEventListener`, `removeEventListener`, `nodeType`                                                                                    |
| Every element             | `tagName`, `nodeName`, `localName`, `namespaceURI`, `ownerDocument`, `isConnected`, `focus`, `blur`                                                                                                                             |
| Its attributes            | `getAttribute`, `setAttribute`, `hasAttribute`, `removeAttribute`, `toggleAttribute`, `getAttributeNames`, `id`, `className`, `classList`, `style`, `dataset`, `title`, `lang`, `dir`, `hidden`, `inert`, `autofocus`           |
| What is around it         | `parentElement`, `parentNode`, `children`, `childElementCount`, `firstElementChild`, `lastElementChild`, `nextElementSibling`, `previousElementSibling`, `closest`, `matches`, `contains`                                       |
| Its content               | `textContent`, `append`, `prepend`, `before`, `after`, `replaceChildren`, `replaceWith`, `remove`, `appendChild`, `insertBefore`, `removeChild`, `replaceChild`, `cloneNode()` without its content                              |
| Some elements             | `value`, `checked`, `defaultChecked`, `defaultValue`, `name`, `type`, `disabled`, `required`, `readOnly`, `placeholder`, `multiple`, `min`, `max`, `step`, `htmlFor`, `open`, `alt`, `src`, `href`, `rel`, `target`, `download` |
| Events                    | `type`, `target`, `currentTarget`, `defaultPrevented`, `preventDefault`, `stopPropagation`, and for those that have them `key`, `repeat`, `button`, `clientX`, `clientY`, `ctrlKey`, `altKey`, `shiftKey`, `metaKey`            |

Selectors can have kinds, `*`, ids, classes, attributes, `:not()`, `:first-child`, `:last-child`, `:checked` and `:scope`, with spaces, `>`, `+`, `~` and commas.

**What is missing says so.** The types have the whole DOM, so your code compiles, and what isn't there yet throws a clear error instead of giving `undefined`:

```
"scrollWidth" of <h1> isn't available yet: see the README of @solidora/web-page-addon-compat
```

The most common members that are still missing:

- On `document`, in both modes: `title`, `cookie`, `createTextNode`, `createDocumentFragment`, `documentElement`, and selectors such as `:hover` or `:nth-child()`.
- On elements, in tests: `innerHTML`, `click()`, `dispatchEvent`, `cloneNode(true)`, text nodes such as `firstChild`, properties such as `onclick`, sizes and scrolling, and `href` or `src` of a relative address, unlike `getAttribute("href")`.

Some things are worth knowing:

- `page.compat.document` itself isn't the browser's `document`, which `element.ownerDocument` gives in production. Its lists, such as the one of `querySelectorAll`, are not a `NodeList` either, but their elements are the browser's own.
- With `capture`, `document` only listens to `focus`, `blur`, `toggle`, `pointerenter` and `pointerleave`, as elements do in tests.
- In tests, events come from the actor, such as `page.get("button#add").actor.perform({ action: "click" })`: `click`, `input`, `change`, `focus`, `blur`, `toggle`, `keydown`, `keyup`, `pointerdown`, `pointermove`, `pointerup`, `pointerenter` and `pointerleave`. Code can listen to others, such as `submit`, but nothing sends them in a test.
- In tests, `toggle` is sent at once, for each change. A browser sends it a little later, and once for several changes in a row.
- In tests, `style` only knows what the element itself was given, as it was written: there are no style sheets, a wrong value isn't refused, and `margin` doesn't change `marginLeft`.
- In tests, there is no `window` and no global `HTMLElement`: code that uses them needs a browser.

## Compatibility

[See compatibility](https://solidora.github.io/typescript/#compatibility)

## License

[MIT](https://github.com/solidora/web-page-ts/blob/main/LICENSE)
