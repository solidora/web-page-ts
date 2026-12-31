# Upgrading from 0.1.0 to 0.2.0

Most names have changed. The [README](README.md) shows the new API in full.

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

## The page and its elements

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

## The events

| 0.1.0                                      | 0.2.0                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| `onInput()`, `onChange()`                  | `onValueChanging()`, `onValueChanged()`                                     |
| `onFocus()`, `onBlur()`                    | `onFocused()`, `onUnfocused()`                                              |
| `preventDefault()`, `stopPropagation()`    | `skipBrowserAction()`, `stop()`                                             |
| `repeat`                                   | `isRepeated`                                                                |
| `clientX`, `clientY`                       | `position.x`, `position.y`                                                  |
| `ctrlKey`, `altKey`, `shiftKey`, `metaKey` | `modifiers.control`, `modifiers.alt`, `modifiers.shift`, `modifiers.meta`   |
| `button`, a number that starts at 0        | `button`, a name such as `"primary"`, and `buttonNumber`, which starts at 1 |

## The tests

| 0.1.0                                         | 0.2.0                                          |
| --------------------------------------------- | ---------------------------------------------- |
| `user`, on the page and on the elements       | `actor`                                        |
| `withElement("li", { textContent: "Bread" })` | `with("li", {}, (li) => li.withText("Bread"))` |
| `classNames: ["done"]`, for a new element     | `class: "done"`                                |
| `defaultPrevented`, in what an action returns | `isBrowserActionSkipped`                       |

## The types

| 0.1.0                                                        | 0.2.0                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| `IPagePointerEvent`, `IPointerPosition`, `IModifierKeys`     | `IPointerEvent`, `IPosition`, `IModifiers`                       |
| `IClassList`                                                 | `IClasses`                                                       |
| `IElementCreator`, `IElementGetter`, `IElementsGetter`       | `IElementSource`                                                 |
| `IFocusEventReceiver`                                        | `IOwnEventReceiver`                                              |
| `IPageUser`, `IElementUser`, `ITextFieldUser`, `ISelectUser` | `IPageActor`, `IElementActor`, `ITextFieldActor`, `ISelectActor` |
| `IUserActionResult`, `IPointerButtonOptions`                 | `IActionResult`, `PointerButtonOptions`                          |
| `IInitialElements`, `ElementOptions`                         | `IContentBuilder`, `ElementAttributes`                           |
