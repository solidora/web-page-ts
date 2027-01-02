# Upgrading

## From 0.2.0 to 0.3.0

There is a single method to listen, `on()`, on `page.body` and on the elements:

```ts
// 0.2.0
page.onKeyDown("ControlOrMeta+S", save);
page.onClick("button.remove", ({ element }) => element.closest("li")?.remove());
page.getAll("li");
page.create({ kind: "li", onClick: open, onKeyDown: { Enter: open } });
```

```ts
// 0.3.0
page.body.on({ event: "keyDown", key: "ControlOrMeta+S", do: save });
page.body.on({
  event: "click",
  where: "button.remove",
  do: ({ listenedElement }) => listenedElement.closest("li")?.remove(),
});
page.body.getAll("li");
page.create({
  kind: "li",
  on: [
    { event: "click", do: open },
    { event: "keyDown", key: "Enter", do: open },
  ],
});
// In a test:
page.get("input#name").actor.perform([
  { action: "type", with: "Ada" },
  { action: "press", with: "Enter" },
]);
```

| 0.2.0                                                                                                                         | 0.3.0                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `onClick(handler)`, and each other `on...()`                                                                                  | `on({ event: "click", do: handler })`: the name without "on"                                              |
| `onClick("li", handler)`                                                                                                      | `on({ event: "click", where: "li", do: handler })`                                                        |
| `onKeyDown("Enter", handler)`                                                                                                 | `on({ event: "keyDown", key: "Enter", do: handler })`                                                     |
| `page.getAll()`, `page.onClick()` and the others                                                                              | `page.body.getAll()`, `page.body.on()`                                                                    |
| `element` and `target`, in an event                                                                                           | `listenedElement` and `triggeringElement`                                                                 |
| `element` is `undefined`, for a listener of the page                                                                          | `listenedElement` is the body                                                                             |
| `onClick: handler`, in a new element                                                                                          | `on: [{ event: "click", do: handler }]`                                                                   |
| `stop()`, in an event                                                                                                         | `stopPropagation()`                                                                                       |
| `skipBrowserAction()`, on a change of value, and `stop()` too on the events that stay on their element, such as `onFocused()` | none: they did nothing                                                                                    |
| `IPointerEventReceiver`, `IKeyEventReceiver`, `IValueEventReceiver`, `IOwnEventReceiver`, etc.                                | `IEventReceiver<"click" \| "pointerDown">`                                                                |
| `actor.type("Ada")`, and each other method of an actor                                                                        | `actor.perform({ action: "type", with: "Ada" })`                                                          |
| `IPageActor`, `IElementActor`, `ITextFieldActor`, `ISelectActor`                                                              | `PageActor`, `ElementActor<"li">`, `ElementActor<"input">`, `ElementActor<"select">`, or `IActor<"type">` |

`page.body` now gets the events of all that the page displays, even around the `<body>` of HTML.

## From 0.1.0 to 0.2.0

Most names have changed. The [README](README.md) shows the API of today in full.

```ts
// 0.1.0
const name = page.getElement("input#name");
page.getElement("button#add").onClick((event) => {
  event.preventDefault();
  const task = page.createElement("li");
  task.textContent = name.value;
  page.getElement("ul#tasks").append(task);
  name.value = "";
});
```

```ts
// 0.2.0
const name = page.get("input#name");
page.get("button#add").onClick((event) => {
  event.skipBrowserAction();
  page.get("ul#tasks").content.add("li", {}, (li) => li.withText(name.value));
  name.value = "";
});
```

### The page and its elements

| 0.1.0                                                   | 0.2.0                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------- |
| `getElement()`, `getElements()`, `createElement()`      | `get()`, `getAll()`, `create()`                                            |
| `classNames`, in a filter                               | `classes`                                                                  |
| `append(a)`                                             | `content.add([a])`                                                         |
| `textContent`                                           | `content.text`                                                             |
| `classList`, `classList.contains()`                     | `classes`, `classes.has()`                                                 |
| `blur()`                                                | `unfocus()`                                                                |
| `ariaExpanded`, `role`                                  | `aria.expanded`, `aria.role`                                               |
| `getAttribute()`, `setAttribute()`, `removeAttribute()` | the properties, `aria`, or `attributes` for the names with a dash          |
| `getElement("input#age")`, for a "number" input         | `get("input#age[type='number']")`: its `value` is a number, or `undefined` |

### The events

| 0.1.0                                      | 0.2.0                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| `onInput()`, `onChange()`                  | `onValueChanging()`, `onValueChanged()`                                     |
| `onFocus()`, `onBlur()`                    | `onFocused()`, `onUnfocused()`                                              |
| `preventDefault()`, `stopPropagation()`    | `skipBrowserAction()`, `stop()`                                             |
| `repeat`                                   | `isRepeated`                                                                |
| `clientX`, `clientY`                       | `position.x`, `position.y`                                                  |
| `ctrlKey`, `altKey`, `shiftKey`, `metaKey` | `modifiers.control`, `modifiers.alt`, `modifiers.shift`, `modifiers.meta`   |
| `button`, a number that starts at 0        | `button`, a name such as `"primary"`, and `buttonNumber`, which starts at 1 |

### The tests

| 0.1.0                                         | 0.2.0                                          |
| --------------------------------------------- | ---------------------------------------------- |
| `user`, on the page and on the elements       | `actor`                                        |
| `withElement("li", { textContent: "Bread" })` | `with("li", {}, (li) => li.withText("Bread"))` |
| `classNames: ["done"]`, for a new element     | `class: "done"`                                |
| `defaultPrevented`, in what an action returns | `isBrowserActionSkipped`                       |

### The types

| 0.1.0                                                        | 0.2.0                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| `IPagePointerEvent`, `IPointerPosition`, `IModifierKeys`     | `IPointerEvent`, `IPosition`, `IModifiers`                       |
| `IClassList`                                                 | `IClasses`                                                       |
| `IElementCreator`, `IElementGetter`, `IElementsGetter`       | `IElementSource`                                                 |
| `IFocusEventReceiver`                                        | `IOwnEventReceiver`                                              |
| `IPageUser`, `IElementUser`, `ITextFieldUser`, `ISelectUser` | `IPageActor`, `IElementActor`, `ITextFieldActor`, `ISelectActor` |
| `IUserActionResult`, `IPointerButtonOptions`                 | `IActionResult`, `PointerButtonOptions`                          |
| `IInitialElements`, `ElementOptions`                         | `IContentBuilder`, `ElementAttributes`                           |
