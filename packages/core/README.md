# @solidora/web-page

[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz_small.svg)](https://stackblitz.com/github/solidora/web-page-ts/tree/main/playground)
[![npm](https://img.shields.io/npm/v/@solidora%2Fweb-page.svg?cacheSeconds=43200)](https://npmx.dev/package/@solidora/web-page)
[![jsr](https://img.shields.io/jsr/v/@solidora/web-page?cacheSeconds=43200)](https://jsr.io/@solidora/web-page)
[![license](https://img.shields.io/npm/l/@solidora/web-page?cacheSeconds=43200)](https://github.com/solidora/web-page-ts/blob/main/LICENSE)

<p align="center">
  <a href="https://solidora.github.io"><img alt="Solidora" src="https://solidora.github.io/solidora-mark.svg" height="128"></a>
</p>

## Solid web pages. Own DOM. Better tests.

`@solidora/web-page` is a plain and DI-friendly object that replaces direct calls to `document` and `window`: find and change elements, and react to clicks, typing, keyboard shortcuts and new sizes.

The browser's page in production, a page in memory whose actor is your test in tests.  
ESM and CommonJS, for browsers. The deterministic provider also runs in Node, Deno, Bun and Workers.

**`@solidora/web-page` is still in a PRE-MAJOR version and subject to BREAKING CHANGES!**

## Philosophy

`@solidora/web-page` makes the page an explicit, injectable dependency of your own logic: shortcuts, forms, drag and drop, drawing.

Pages are scoped per call site and never leak into unrelated code, making tests deterministic by design. In a test, the only elements are the ones your test declared, and nothing happens until your test acts. No global patch, no browser to start.

> [!NOTE]
> @solidora/web-page is a **work in progress**!
> In its current state, it only covers a small part of the DOM, with an API of its own.
> In tests, the page in memory has no layout, no style sheets and no HTML parser: only a real browser can tell whether a button is visible.
> Components of a framework that uses the DOM by itself, such as React or Vue, still need the tools made for them.

## Features

- **Several modes**: native and manual (your test is the actor) - same API for production and tests.
- **Compile-time CSS selectors**: `getAll("ul#tasks > li.done")` gives list items, and a mistake in the selector doesn't compile.
- **Exact types**: `get("input#name")` has a `placeholder`, `get("button#save")` has none, and a typo in an attribute, a style or a role doesn't compile.
- **New elements in one go**: write them with chained calls or as plain objects, with their attributes, content and events.
- **Typed shortcuts**: `"ControlOrMeta+S"` is completed by your editor, and a typo doesn't compile.
- **Prepared swaps**: draw a new version of a section in advance, then show it in one go, with the focus and what the user typed.
- **An actor for your tests**: clicks, typing, shortcuts, drags and choices send the same events as a browser, in the same order.
- **Only in tests**: the code can't use the actor, as production elements don't have one.
- **Any keyboard**: test the shortcuts of a Mac on any computer.
- **One way to listen**: `on({ event: "click", where: "button.remove", do: ... })`, where each event only takes and gives what makes sense for it.
- **Narrow interfaces**: code can ask for only what it uses, such as `IEventReceiver<"pointerDown">`.
- **Extensible**: add your own features to the page, with [addons](#addons).
- **No dependency**, and tree-shakable: no deterministic web page providers bundled when not imported.

## Install

```bash
npm install @solidora/web-page
```

```bash
deno add jsr:@solidora/web-page
```

## Usage

```typescript
// PROD: import the default production provider
import { createWebPageProvider, type IWebPageProvider } from "@solidora/web-page";

class TaskList {
  constructor(page: IWebPageProvider, save: (tasks: readonly string[]) => void) {
    const name = page.get("input#name");
    const tasks = page.get("ul#tasks");

    page.get("button#add").on({
      event: "click",
      do: () => {
        tasks.content.add("li", { class: "task" }, (task) => task.withText(name.value));
        name.value = "";
      },
    });
    tasks.on({
      event: "click",
      where: "li",
      do: ({ listenedElement }) => listenedElement.remove(),
    });
    page.body.on({
      event: "keyDown",
      key: "ControlOrMeta+S",
      do: (event) => {
        event.skipBrowserAction();
        save(tasks.getAll("li").map((task) => task.content.text));
      },
    });
  }
}

// use the page of the browser
new TaskList(createWebPageProvider().asNative().create(), (tasks) => send(tasks));
```

```typescript
// TEST: import the deterministic one
import { createWebPageProvider } from "@solidora/web-page/deterministic";

it("adds, removes and saves tasks", () => {
  // create a page in memory
  const page = createWebPageProvider()
    .asManual((manual) =>
      manual.withInitialBody((body) =>
        body
          .with("input", { id: "name" })
          .with("button", { id: "add" })
          .with("ul", { id: "tasks" }, (tasks) =>
            tasks.with("li", (task) => task.withText("Buy bread")),
          ),
      ),
    )
    .create();
  const save = vi.fn();
  new TaskList(page, save);

  // do what a user does
  page.get("input#name").actor.perform({ action: "type", with: "Call Ada" });
  page.get("button#add").actor.perform({ action: "click" });
  page.body.getAll("ul#tasks > li")[0].actor.perform({ action: "click" }); // removes "Buy bread"
  page.actor.perform({ action: "press", with: "Control+S" });

  expect(save).toHaveBeenCalledWith(["Call Ada"]);
});
```

Similar idea for the pointer - a drawing that asks only for what it uses, and knows nothing about which mode backs it:

```typescript
// PROD: a drawing, injected with a native element
import { createWebPageProvider, type IEventReceiver } from "@solidora/web-page";

class Drawing {
  readonly points: [number, number][] = [];

  constructor(canvas: IEventReceiver<"pointerDown" | "pointerMove" | "pointerUp">) {
    canvas.on({
      event: "pointerDown",
      do: () => {
        const move = canvas.on({
          event: "pointerMove",
          do: ({ position }) => this.points.push([position.x, position.y]),
        });
        const up = canvas.on({
          event: "pointerUp",
          do: () => {
            move.dispose();
            up.dispose();
          },
        });
      },
    });
  }
}

const page = createWebPageProvider().asNative().create();
new Drawing(page.get("canvas#drawing"));
```

```typescript
// TEST: same drawing, injected with a manual element instead
it("draws while the button is down", () => {
  const page = createWebPageProvider()
    .asManual((manual) => manual.withInitialBody((body) => body.with("canvas", { id: "drawing" })))
    .create();
  const canvas = page.get("canvas#drawing");
  const drawing = new Drawing(canvas);

  canvas.actor.perform({ action: "pointerDown" });
  page.actor.perform([
    { action: "pointerMove", with: { position: { x: 50, y: 60 } } },
    { action: "pointerUp" },
    { action: "pointerMove", with: { position: { x: 70, y: 80 } } },
  ]);

  expect(drawing.points).toEqual([[50, 60]]);
});
```

## Page modes

| Mode   | Behavior                                               | Typical use       | Note                                                      |
| ------ | ------------------------------------------------------ | ----------------- | --------------------------------------------------------- |
| Native | The page that the code runs in                         | Production        | Needs a browser: elsewhere, `create()` throws             |
| Manual | A page in memory, where your test does what a user can | Tests of the code | The listeners have all run when `actor.perform()` returns |

```typescript
createWebPageProvider().asNative().create(); // from "@solidora/web-page"

// from "@solidora/web-page/deterministic"
createWebPageProvider()
  .asManual((manual) =>
    manual
      .withInitialBody((body) => body.with("button", { id: "save", disabled: true }))
      .withKeyboard("mac"),
  )
  .create();
```

- `withInitialBody` declares what the body contains at first. Without it, the body of a manual page is empty.
- It describes elements as [everywhere else](#new-elements), in chained calls or as a list of plain objects, with their events.
- `withKeyboard` is `"pc"` (the default) or `"mac"`, whatever computer runs the test.

The native page also has `withInitialBody`, so that production and tests can start with the same content:

```typescript
import type { InitialContent } from "@solidora/web-page";

const content: readonly InitialContent[] = [
  { kind: "input", attributes: { id: "name" } },
  { kind: "button", attributes: { id: "add" }, content: ["Add"] },
];

// from "@solidora/web-page"
createWebPageProvider()
  .asNative((native) => native.withInitialBody(content))
  .create();

// from "@solidora/web-page/deterministic"
createWebPageProvider()
  .asManual((manual) => manual.withInitialBody(content))
  .create();
```

- There, it replaces everything that the body contains, each time that `create()` is called. The user sees nothing of it until your code runs, unlike the HTML of the page.
- If your HTML describes the page instead, remember that it has none of the events that a test declares in `withInitialBody`: your code must add them.

## Baseline API

### The page and its body

`page.body` is everything that the page displays: you search it, add to it and listen to it, as you do with any other element. It is more than the `<body>` of HTML, which can end before the bottom of the window: a click in the empty space below is one on `page.body` too.

The page itself only has what is not about what it displays: `get`, which finds any element by its id, `create`, for an element that isn't displayed yet, and `on`, for [the user who leaves](#leaving-the-page).

### Elements

An element is found by its kind, which gives its type, and by a CSS selector for more. Kinds are the HTML tag names, but for `"checkbox"` and `"radio"`, which are inputs in HTML.

`get` is on the page, and the others on `page.body` and on every element:

| Method                                        | Gives                                                                 |
| --------------------------------------------- | --------------------------------------------------------------------- |
| `get("kind#id")`                              | The element. Throws when it is missing                                |
| `get(kind, { id })`                           | The same, for any id                                                  |
| `getAll(kind)`                                | Every element of this kind inside, in page order                      |
| `getAll(kind, filter)`                        | Those that have some classes and attributes                           |
| `getAll(selector)`                            | Every element that a selector finds, e.g. `"ul#tasks > li.done"`      |
| `element.getAll("li", { level: "children" })` | Only what is directly inside: the default level is `"descendants"`    |
| `element.closest(kind)`                       | The element itself or its nearest parent of this kind, or `undefined` |
| `element.matches(selector)`                   | Whether the selector finds this element                               |

`get` also throws when the element is of another kind. For an element that may be missing, use the list, which is then empty:

```typescript
const [banner] = page.body.getAll("div#banner");
banner?.remove();
```

#### Selectors

TypeScript reads the selector: its last part gives the type of the elements, and a mistake doesn't compile.

```typescript
page.get("input#name").value;
page.get(`li#task-${number}`).remove();
page.body.getAll("checkbox.urgent").filter(({ checked }) => checked);
page.body.getAll("ul#tasks > li.done").forEach((task) => task.remove());
page.body.getAll('a[target="_blank"]').forEach((link) => (link.rel = "noopener"));
page.body.getAll("select, textarea").map(({ value }) => value);
```

| Selector             | Finds                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| `li`                 | A kind: each part starts with one                                             |
| `li#first`           | With this id                                                                  |
| `input[type='date']` | An input of this type, with [its own types](#inputs)                          |
| `li.done.urgent`     | With these classes, which come after the id                                   |
| `input[required]`    | With this attribute, which comes after the classes                            |
| `a[target="_blank"]` | With this exact value, in double or single quotes                             |
| `a[href^="https"]`   | With a value that starts so. `$=` is for its end, and `*=` for any part of it |
| `li:not(.done)`      | Without this class, or this attribute: `:not([title])`. It comes last         |
| `ul#tasks button`    | Inside, at any depth                                                          |
| `ul#tasks > li`      | Directly inside, with one space on each side                                  |
| `input, textarea`    | What any of them finds, in page order                                         |

The rest of CSS is not there: no `*`, no `+` or `~`, no `:first-child` or other pseudo-class. An attribute is not what the user typed or checked since: for that, filter the list, as above.

As in the DOM, `element.getAll("ul li")` gives what is inside of the element, but its `ul` can be a parent of it.

#### What a selector can't say

Ids, classes and values with characters that CSS uses go outside of the selector:

```typescript
page.get("li", { id: "1.2" });
page.body.getAll("li", { classes: ["done", "md:flex"] });
page.body.getAll("a", { attributes: { title: 'Say "hi"', target: true } });
```

Elements must have all of it. `true` is for an attribute that is there, whatever its value: `{ "aria-hidden": true }` also finds `aria-hidden="false"`, and `{ "aria-hidden": "true" }` doesn't.

#### Using an element

```typescript
const country = page.get("select#country");
country.value = "BE"; // the code chooses: no event
country.focus(); // also unfocus
country.classes.toggle("known"); // also add, remove, has, getAll and clear
country.style.set({ "background-color": "gold" }); // the names of CSS
country.attributes.set({ "data-task": 3 }); // yours: their name has a dash
country.aria.label = "Country";
```

- `style` and `attributes` have `set`, `get`, `getOrNone`, `has`, `getAll`, `remove` and `clear`. `set` changes what it names and keeps the rest. `get` throws when the value is missing, `getOrNone` gives `undefined`.
- `style` is what is written on the element itself: it knows nothing of your style sheets.

The usual attributes of HTML are properties, typed by the kind. When missing, a text is empty, a boolean is `false` and a number is `undefined`, unless said otherwise below. Setting `undefined` removes a text or a number:

| Kind                 | Properties                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every element        | `id`, `title`, `lang`, `dir`, `tabIndex`, `accessKey`, `hidden`, `inert`, `autofocus`, `popover`, `contentEditable`, `draggable`, `spellcheck`, `translate`, `autocapitalize`, `inputMode`, `enterKeyHint` |
| `a`                  | `href`, `target`, `rel`, `download`, `hreflang`, `type`, `ping`, `referrerPolicy`                                                                                                                          |
| `img`                | `src`, `alt`, `width`, `height`, `srcset`, `sizes`, `useMap`, `isMap`, `loading`, `decoding`, `fetchPriority`, `crossOrigin`, `referrerPolicy`                                                             |
| `audio`, `video`     | `src`, `controls`, `autoplay`, `loop`, `preload`, `crossOrigin`, and on `video` `poster`, `width`, `height`, `playsInline`                                                                                 |
| `iframe`             | `src`, `srcdoc`, `name`, `width`, `height`, `allow`, `allowFullscreen`, `sandbox`, `loading`, `referrerPolicy`                                                                                             |
| `canvas`             | `width`, `height`                                                                                                                                                                                          |
| `form`               | `name`, `action`, `method`, `enctype`, `acceptCharset`, `target`, `rel`, `autocomplete`, `noValidate`                                                                                                      |
| `label`, `output`    | `htmlFor`, and on `output` `name`, `form`                                                                                                                                                                  |
| `input`, `textarea`  | `value`, `name`, `form`, `placeholder`, `autocomplete`, `required`, `readOnly`, `disabled`, `minLength`, `maxLength`, `dirName`                                                                            |
| `input`              | also `type`, `accept`, `capture`, `list`, `pattern`, `size`, `min`, `max`, `step`, `multiple`, and `src`, `alt`, `width`, `height` for an image                                                            |
| `textarea`           | also `rows`, `cols`, `wrap`                                                                                                                                                                                |
| `select`             | `value`, `name`, `form`, `autocomplete`, `required`, `multiple`, `size`, `disabled`                                                                                                                        |
| `checkbox`, `radio`  | `checked`, `name`, `form`, `required`, `disabled`, and `value` on `radio`                                                                                                                                  |
| `button`             | `type`, `name`, `value`, `form`, `disabled`, `popoverTarget`, `popoverTargetAction`                                                                                                                        |
| `button`, `input`    | `formAction`, `formEnctype`, `formMethod`, `formNoValidate`, `formTarget`                                                                                                                                  |
| `option`, `optgroup` | `label`, `disabled`, and `value` on `option`                                                                                                                                                               |
| `fieldset`           | `name`, `form`, `disabled`                                                                                                                                                                                 |
| `details`, `dialog`  | `open`                                                                                                                                                                                                     |
| `td`, `th`           | `colSpan`, `rowSpan`, `headers`, and on `th` `scope`, `abbr`                                                                                                                                               |
| `ol`                 | `start`, `type`, `reversed`                                                                                                                                                                                |
| `li`                 | `value`                                                                                                                                                                                                    |
| `meter`, `progress`  | `value`, `max`, and on `meter` `min`, `low`, `high`, `optimum`                                                                                                                                             |
| `time`, `del`, `ins` | `dateTime`, and `cite` on `del` and `ins`                                                                                                                                                                  |

The rarer kinds, such as `source`, `track`, `object` or `area`, have theirs too.

Those that only have some values have them as their type, so that a typo doesn't compile:

```typescript
page.get("button#save").type = "submit"; // "submit" | "button" | "reset"
page.get("input#mail").autocomplete = "work email";
page.get("img#logo").loading = "lasy"; // doesn't compile
```

When one is missing or has a wrong value, it is the default of HTML, such as `"submit"` for a button. If HTML has none, or lets the browser choose, it is `undefined`. Setting `undefined` removes it.

Addresses, such as `href`, `src` or `action`, are what is written, e.g. `"/help"`: the DOM gives the whole address instead.

#### Inputs

The value, `min` and `max` depend on the type of the input. Say it in the selector, and TypeScript knows it:

```typescript
const age = page.get("input#age[type='number']");
age.value; // a number, or undefined when it is empty
age.min = 18;
page.get("input#birth[type='date']").max = "2030-01-31"; // no Date: a text, which TypeScript checks
page.create("input[type='time']");
```

`get` throws when the input has another type. An input of numbers always has to be found so, as its value isn't a text: `get("input#age")` throws too, and `getAll("input")` gives values that are texts or numbers. A date that doesn't exist, such as `"2030-02-31"`, throws a `TypeError`. A checkbox and a radio button are kinds of their own: `checkbox#done`, and not `input[type='checkbox']`.

#### ARIA

`aria` has the role and the ARIA attributes, without their prefix, with exact types:

```typescript
const { aria } = page.get("button#menu");
aria.expanded = !aria.expanded; // a boolean, where HTML has "true" or "false"
aria.hasPopup = "menu"; // boolean | "menu" | "listbox" | "tree" | "grid" | "dialog"
aria.level = 2; // number | undefined
aria.controls = "file-menu"; // ids, with a space between them
aria.role = "menuitm"; // doesn't compile
```

- One that is missing, or that has a wrong value, is `false` if it can be a boolean, an empty text if it is a text, and `undefined` otherwise. Setting `undefined` removes it.
- Setting `false` writes `"false"`: `aria-expanded="false"` says that something is closed, and no `aria-expanded` that there is nothing to open. `element.matches("button[aria-expanded]")` tells them apart.
- For `current` and `invalid`, a wrong value is `true`, as in the ARIA standard.

### New elements

`content.add` creates an element at the end of another one, and gives it. The attributes have their names of HTML, and a function describes the rest. Both are optional:

```typescript
const task = page.get("ul#tasks").content.add("li", { class: "task", "data-task": 3 }, (li) =>
  li
    .with("label", (label) => label.with("checkbox").withText("Buy bread"))
    .with("button", { type: "button" }, (button) =>
      button.withText("Remove").on({
        event: "click",
        do: ({ listenedElement }) => listenedElement.closest("li")?.remove(),
      }),
    ),
);
```

Or describe them as plain objects, for instance from your own data. A content is always a list, of objects, texts, and elements that exist already, which then move. An `undefined` one is skipped:

```typescript
import type { ElementDeclaration } from "@solidora/web-page";

const toItem = (text: string, isUrgent: boolean): ElementDeclaration => ({
  kind: "li",
  attributes: { class: "task" },
  content: [text, isUrgent ? { kind: "b", content: ["!"] } : undefined],
  on: [
    { event: "click", do: ({ listenedElement }) => listenedElement.classes.toggle("done") },
    { event: "keyDown", key: "Delete", do: ({ listenedElement }) => listenedElement.remove() },
  ],
});
page.get("ul#tasks").content.replaceWith([toItem("Buy bread", true), toItem("Call Ada", false)]);
```

`add`, `addAt`, `addSiblingAt` and `create` take both forms:

| Method                             | Adds                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| `content.add(...)`                 | At the end                                                                                  |
| `content.addAt(place, ...)`        | At `"start"`, at `"end"`, or at an index among the elements                                 |
| `content.addText(text)`            | A text at the end                                                                           |
| `content.replaceWith(list)`        | A list, instead of all that was there                                                       |
| `content.clear()`                  | Nothing: it empties the element                                                             |
| `element.addSiblingAt(place, ...)` | Beside the element: `"previous"`, `"next"`, or `"start"`, `"end"` or an index in its parent |
| `page.create(...)`                 | Nowhere yet: the element is on the page once you add it. It also takes a single object      |

`content.getAll()` gives what is directly inside, and `content.text` reads or replaces everything by a text. Everything is checked before anything changes on the page, but for the `value` of a new `select`: it needs its options first.

In a function, `withAttribute("hidden")` is the same as `{ hidden: true }`, and wins over the object. A few attributes only say how an element starts, and have no property: `muted` for a new `audio` or `video`, `selected` for a new `option`, `value` for a new `checkbox`.

### Events

Every element listens with `on`, and so does `page.body`:

```typescript
const listener = page.body.on({
  event: "keyDown",
  key: "ControlOrMeta+S",
  do: (event) => event.skipBrowserAction(),
});
listener.dispose(); // stops listening
```

`do` gets a single object, with the `listenedElement`, the `triggeringElement` that the event comes from, which can be inside of it, and more:

| Events                                                                      | The object also has                                                                           |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `"click"`, `"pointerDown"`, `"pointerMove"`, `"pointerUp"`                  | `position`, `button`, `buttonNumber`, `modifiers`, `stopPropagation()`, `skipBrowserAction()` |
| `"pointerEnter"`, `"pointerLeave"`                                          | `position`, `button`, `buttonNumber`, `modifiers`                                             |
| `"keyDown"`, `"keyUp"`                                                      | `key`, `isRepeated`, `modifiers`, `stopPropagation()`, `skipBrowserAction()`                  |
| `"valueChanging"` (each character), `"valueChanged"` (once done)            | `value`, or `checked` for a checkbox and a radio button, and `stopPropagation()`              |
| `"focused"`, `"unfocused"`                                                  |                                                                                               |
| `"openChanged"`, for a `details`                                            | `open`                                                                                        |
| `"loaded"`, for `img`, `iframe`, `embed`, `object` and `track`              |                                                                                               |
| `"loadFailed"`, for `img`, `audio`, `video`, `source`, `object` and `track` |                                                                                               |
| `"sizeChanged"`                                                             | `size`, without `triggeringElement`                                                           |
| `"visibilityChanged"`, on `page.body`                                       | `visible`, without `triggeringElement`                                                        |
| `"selectionChanged"`, on `page.body`                                        | `text`                                                                                        |

`skipBrowserAction()` skips what the browser would do by itself, such as following a link.

TypeScript knows all of this: an event on a kind that doesn't have it, or a `key` on a click, doesn't compile.

#### Listening to what is inside

With `where`, a selector, an element listens to the elements inside that it finds, even those that you add later. `listenedElement` is then the one that it found:

```typescript
page.get("ul#tasks").on({
  event: "click",
  where: "button.remove",
  do: ({ listenedElement }) => listenedElement.closest("li")?.remove(),
});
page.body.on({
  event: "keyDown",
  where: "input",
  key: "Enter",
  do: ({ listenedElement }) => listenedElement.unfocus(),
});
```

When the user clicks on a `<b>` in such a button, `listenedElement` is the button and `triggeringElement` is the `b`. The DOM calls the latter `target`.

- A click on a button is also a click on what contains it: the listeners of the button run first, then those of each parent, and those of `page.body` last. `event.stopPropagation()` keeps it from the parents that remain. This goes for all the events with `stopPropagation()`.
- `"pointerEnter"`, `"pointerLeave"`, `"focused"`, `"unfocused"`, `"openChanged"`, `"loaded"` and `"loadFailed"` are about one element only: to hear those of the elements inside, a parent needs `where`.
- `"sizeChanged"`, `"visibilityChanged"` and `"selectionChanged"` have no `where`, and neither do the listeners of a [new element](#new-elements) that is a plain object.

#### Keys

`key` is optional: without it, `do` gets every key.

- For `"keyDown"`, it is a shortcut: a key after its modifiers, always in the order `Control`, `Alt`, `Shift`. `Meta` is Command on a Mac, and `ControlOrMeta` is Command on a Mac but Control elsewhere. It has to be exact: `"Control+S"` doesn't react to Control+Shift+S.
- For `"keyUp"`, it is a key alone, such as `"Space"`, whatever else is held.

#### Good to know

- On `page.body`, `"pointerEnter"` and `"pointerLeave"` are about the whole page, and `"sizeChanged"` about the part of the browser that shows it.
- `button` is `"primary"`, `"middle"`, `"secondary"` or `"extra"`, for any other one. `buttonNumber` tells the extra ones apart: 4, 5 and so on. Both are `undefined` when the pointer only moves.
- `"openChanged"` and `"sizeChanged"` also tell what the code does, and never what was already so when you began to listen. A browser says it a little later, and once for several changes in a row, but a page in memory says each one at once.
- A browser never tells the size of what is in a line of text, such as a `span`.
- `"loaded"` isn't told for what was already there: listen before you set the `src`.
- `"selectionChanged"` gives the `text` that is now selected, in the page or in a field, or `""` for nothing. Its `triggeringElement` contains all of it.

#### Leaving the page

The page itself has one event, for what would be lost:

```typescript
page.on({
  event: "leaving",
  do: ({ askToConfirm }) => {
    if (!isSaved) askToConfirm();
  },
});
```

The browser then asks the user, in its own words, whether they really leave. It only does so when they have already used the page.

### Swapping a section

Replacing a large section takes time, as the browser computes the place of everything in it. `prepareSwap` does most of it in advance, while the user still sees and uses the old version:

```typescript
const prepared = await page.get("ul#tasks").prepareSwap((next) => {
  // next is a copy of the list, with nothing inside
  for (const text of ["Buy bread", "Call Ada"]) {
    next.content.add("li", (task) => task.withText(text));
  }
});
const tasks = prepared.swap(); // shows it, and gives the new list
```

- The function can be `async`, for instance to load what it needs.
- `prepared.dispose()` forgets the new version instead.
- Use the same ids in both versions: the new one only gets them at the swap, so `get` always finds what the user sees.
- What has the same id and the same kind in both versions keeps its focus, its scroll position, and what the user typed, checked or chose. The rest is new.
- A swap never waits for the user. If they press a button before it and release after it, the button with the same id gets the click, without the few permissions that a browser only gives to a real click, such as opening a window.
- Listeners stay on the old elements: put them on `page.body` or on a parent of the section, with `where`, or add them to the new elements. After an `await`, an element that you found before may be an old one: find it again.
- Any element of the page can be swapped, but not the body.

With 1,000 rows, showing the new version took 4 ms in Chrome and 9 ms in Firefox, instead of 30 ms and 25 ms. How much you gain depends on the page:

- **Style the section with classes, not ids.** The new version has no id until the swap, so a rule such as `#tasks li` applies only then: a swap can take longer than without a preparation.
- In a flex row, or in a grid with a gap, the browser can't draw the new version in advance. The swap works, but isn't faster.
- During a preparation, both versions are in the page. It can show if the styles count elements, as `:last-child` or `:nth-child` do.

### The actor of your tests

The actor does what a user can do on the page. Every element of a manual page has an `actor`:

| Action                        | `with`                                      | On                          |
| ----------------------------- | ------------------------------------------- | --------------------------- |
| `"click"`                     | `{ position, modifiers }`, optional         | Every element               |
| `"pointerDown"`               | `{ button, position, modifiers }`, optional | Every element               |
| `"pointerUp"`                 | `{ button, position, modifiers }`, optional | Every element, and the page |
| `"pointerMove"`               | `{ position, modifiers }`, optional         | Every element, and the page |
| `"pointerLeave"`              | `{ position, modifiers }`, optional         | The page                    |
| `"press"`                     | A shortcut, such as `"Control+S"`           | Every element, and the page |
| `"type"`                      | The text                                    | `input` and `textarea`      |
| `"selectOption"`              | The value of the option                     | `select`                    |
| `"selectText"`                | The text, or nothing for all of it          | Every element               |
| `"resize"`                    | `{ width, height }`                         | Every element, and the page |
| `"hide"`, `"show"`, `"leave"` |                                             | The page                    |
| `"load"`, `"failToLoad"`      |                                             | What can be loaded          |

`perform` does one action, or a list of them in this order:

```typescript
page.get("canvas#drawing").actor.perform({ action: "pointerDown", with: { button: "secondary" } });
page.get("input#name").actor.perform([
  { action: "type", with: "Call Ada" },
  { action: "press", with: "Enter" },
]);
```

TypeScript only accepts what the element can get: `"type"` on a button doesn't compile.

On the page, the actor acts where the focus or the pointer is. An `"extra"` button needs its `buttonNumber`. The actions that send one event say whether the code skipped the action of the browser, and a list gives the result of each:

```typescript
const save = page.actor.perform({ action: "press", with: "Control+S" });
expect(save.isBrowserActionSkipped).toBe(true);
```

There is no layout in memory, and nothing is loaded: `resize`, `load` and `failToLoad` are for your test to say what a browser would. `leave` stays on the page, and says whether the code asked to confirm:

```typescript
page.get("img#logo").actor.perform({ action: "failToLoad" });
page.actor.perform({ action: "resize", with: { width: 400, height: 800 } });
expect(page.actor.perform({ action: "leave" }).isConfirmationAsked).toBe(false);
```

The actor does what a browser would let a user do: a click gives the focus, checks a checkbox, goes from a label to its field and opens a `details` from its `summary`, and a disabled button, or one in a disabled `fieldset`, has no click. An error thrown by one of your listeners goes up to the test.

Some effects are not simulated: `press` sends the events of the keys, and never writes, moves the focus or clicks. Only Enter does more: it ends the change of an `input`. `type` writes any text, whatever the `maxLength` or the `pattern`. Submitting a form, opening a popover, scrolling, the clipboard and dropping files don't exist either. A `hidden` or `inert` element still reacts to your test, though a real user couldn't use it.

### Addons

An addon gives the page something more, in production and in tests:

- [Compat addon](https://npmx.dev/package/@solidora/web-page-addon-compat) - keep the DOM's own names and types, with `page.compat.document`, while you move existing code.

To make your own, write a function that makes it, and give what it returns to `use()`, before the mode:

```typescript
import { createWebPageProvider, type IAddon } from "@solidora/web-page";

interface IWithForms {
  readonly forms: { setDisabled(isDisabled: boolean): void };
}

const formsAddon = (): IAddon<IWithForms> => ({
  name: "forms",
  attach: ({ page }) => ({
    forms: {
      setDisabled(isDisabled) {
        for (const button of page.body.getAll("button")) button.disabled = isDisabled;
      },
    },
  }),
});

const page = createWebPageProvider().use(formsAddon()).asNative().create();
page.forms.setDisabled(true); // the code asks for IWebPageProvider & IWithForms
```

- `attach` runs once for each page, when its initial body is there. It gets the `page`, the `mode` (`"native"` or `"manual"`), and the `document` that the page is built on: the browser's own one in native mode, one in memory in tests.
- An addon can't replace what the page already has.
- An addon for one mode only is an `IAddon<…, INativeAddonHost>`, or an `IAddon<…, IManualAddonHost>`, which also gets the actor. The other mode then doesn't take it.

## Errors

- `Error`: an element that is missing or of another kind, an addon used twice or that adds what the page already has, or, in a test, something that the actor can't do.
- `TypeError`: a wrong argument, or a native provider without a page.
- `RangeError`: a place that its parent doesn't have, such as an index that is too big.

## Learn more

- [CONTRIBUTING.md](https://github.com/solidora/.github/blob/main/CONTRIBUTING.md) - reporting bugs/features, workflow, releases (shared by every solidora repository).
- [DEVELOPMENT.md](https://github.com/solidora/web-page-ts/blob/main/DEVELOPMENT.md) - development setup and commands for this repository.
- [CHANGELOG.md](https://github.com/solidora/web-page-ts/blob/main/packages/core/CHANGELOG.md) - changes log.

## Compatibility

[See compatibility](https://solidora.github.io/typescript/#compatibility)

## Notes

> [!IMPORTANT]
> Create the native provider once the page is there: load your code with `<script type="module">`, which waits for it.

## License

[MIT](https://github.com/solidora/web-page-ts/blob/main/LICENSE)
