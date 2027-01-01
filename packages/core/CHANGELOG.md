# Changelog

## [0.2.0](https://github.com/solidora/web-page-ts/compare/web-page-v0.1.0...web-page-v0.2.0) (2027-01-01)


### ⚠ BREAKING CHANGES

* `getElement()`, `getElements()` and `createElement()` are now `get()`, `getAll()` and `create()`. The types have new names too, e.g. `IPagePointerEvent` is `IPointerEvent`.
* `append()` is now `content.add([...])`, and `textContent` is `content.text`. In tests, `withElement()` is `with()`, which takes the attributes by their names in HTML, and a text is `withText()`.
* `classList` is now `classes`, its `contains()` is `has()`, and `classNames` is `classes` in a filter. `getAttribute()`, `setAttribute()` and `removeAttribute()` are replaced by the properties, by `aria` (`ariaExpanded` is `aria.expanded`, `role` is `aria.role`), and by `attributes` for the names with a dash.
* `onInput()`, `onChange()`, `onFocus()` and `onBlur()` are now `onValueChanging()`, `onValueChanged()`, `onFocused()` and `onUnfocused()`. `blur()` is `unfocus()`.
* in an event, `preventDefault()`, `stopPropagation()` and `repeat` are now `skipBrowserAction()`, `stop()` and `isRepeated`. `clientX` and `clientY` are `position.x` and `position.y`, and `ctrlKey` and the others are in `modifiers`, as `control`, `alt`, `shift` and `meta`. `button` is a name such as `"primary"`, and `buttonNumber` starts at 1.
* the `value` of an input of the type "number" is now a number or `undefined`, and `get()` only finds this input with its type, as in `get("input#age[type='number']")`.
* in tests, `user` is now `actor`, on the page and on the elements. Its methods take a `position`, `modifiers` and the name of a `button`, and what they return has `isBrowserActionSkipped` instead of `defaultPrevented`.
* most names have changed.

### Features

* act on the page of a test with `actor` ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* add `addSiblingAt()`, `matches()`, and a `level` to `getAll()` for what is directly inside only ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* add `onPointerEnter()`, `onPointerLeave()` and `onOpenChanged()` ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* **addon-compat:** add the DOM's own names, with page.compat.document ([#17](https://github.com/solidora/web-page-ts/issues/17)) ([18317a9](https://github.com/solidora/web-page-ts/commit/18317a94355b625322b4f3ab70a56dfd9eec3f7f))
* create elements with their attributes, content and events, in chained calls or from plain objects ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* describe the initial body in native mode too, with `withInitialBody()` ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* extend the page with addons ([#16](https://github.com/solidora/web-page-ts/issues/16)) ([4359f4b](https://github.com/solidora/web-page-ts/commit/4359f4ba856895ad086552ea6fdf7b20c69505a0))
* find and create elements with shorter names ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* give the element, the position, the button and the modifiers of an event by their names ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* listen to the elements inside another one with a selector, even those that come later ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* read and change the classes, the styles and the attributes in the same way ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* read and write the value of an input of numbers as a number ([3515db1](https://github.com/solidora/web-page-ts/commit/3515db1fecad623e375f89df4fe65ac949439727))
* simplify the API, and add elements and content in one go ([#13](https://github.com/solidora/web-page-ts/issues/13)) ([3baabd2](https://github.com/solidora/web-page-ts/commit/3baabd252f0d0c3099420b44e6392dcc2370ae06))

## 0.1.0 (2026-12-30)


### Features

* **core:** add the web page provider ([#1](https://github.com/solidora/web-page-ts/issues/1)) ([4315b5b](https://github.com/solidora/web-page-ts/commit/4315b5b2e4cbc188199fb9f044664ff12e8826dd))
* **core:** add typed properties for the usual attributes ([#4](https://github.com/solidora/web-page-ts/issues/4)) ([72ee97d](https://github.com/solidora/web-page-ts/commit/72ee97db9396fc394ce09a0d1e40dafd1bb4b575))
* **core:** find elements with compile-time CSS selectors ([#3](https://github.com/solidora/web-page-ts/issues/3)) ([79039fe](https://github.com/solidora/web-page-ts/commit/79039fe646f757bff8a9b392359359a64415f787))
* **core:** give the other attributes their exact types ([#5](https://github.com/solidora/web-page-ts/issues/5)) ([763d305](https://github.com/solidora/web-page-ts/commit/763d305416aff6acdb84b37ac6689782604b61fe))
* **core:** swap a section with a version prepared in advance ([#7](https://github.com/solidora/web-page-ts/issues/7)) ([6bd593f](https://github.com/solidora/web-page-ts/commit/6bd593fdd7783b879024e162d4828cbaf2f466f5))
