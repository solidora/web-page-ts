import { describe, expect, it, vi } from "vite-plus/test";
import {
  createWebPageProvider,
  type IInitialElements,
  type IManualWebPageProvider,
  type IPagePointerEvent,
  type Shortcut,
} from "../src/deterministic.ts";
import { countShortcuts } from "./shortcuts.ts";
import { record } from "./record.ts";
import { recordFocus } from "./record-focus.ts";

const createPage = (
  configure: (body: IInitialElements) => IInitialElements,
): IManualWebPageProvider =>
  createWebPageProvider()
    .asManual((manual) => manual.withInitialBody(configure))
    .create();

/** Acts on a page, and gives what happened, the focus of its controls included. */
function logOf(
  configure: (body: IInitialElements) => IInitialElements,
  act: (page: IManualWebPageProvider) => void,
): string {
  const page = createPage(configure);
  const log: string[] = [];
  record(log, page);
  recordFocus(
    log,
    ...page.getElements("input"),
    ...page.getElements("textarea"),
    ...page.getElements("select"),
    ...page.getElements("button"),
    ...page.getElements("checkbox"),
    ...page.getElements("radio"),
  );
  act(page);
  return log.join(" ");
}

const form = (body: IInitialElements): IInitialElements =>
  body
    .withElement("input", { id: "name", value: "z" })
    .withElement("textarea", { id: "notes" })
    .withElement("button", { id: "save" }, (save) => save.withElement("span", { id: "icon" }))
    .withElement("button", { id: "off", disabled: true }, (off) =>
      off.withElement("span", { id: "offIcon" }),
    )
    .withElement("checkbox", { id: "done" })
    .withElement("radio", { id: "red", checked: true, attributes: { name: "color" } })
    .withElement("radio", { id: "blue", attributes: { name: "color" } })
    .withElement("ul", { id: "list" }, (list) =>
      list.withElement("li", { id: "one" }).withElement("li", { id: "two" }),
    );

// The expected events are those that Chrome 137 and Firefox 141 both send for the same actions.
describe("the pointer", () => {
  it("clicks, which gives the focus", () => {
    expect(
      logOf(form, (page) => {
        page.getElement("button", { id: "save" }).user.click();
        page.getElement("span", { id: "icon" }).user.click();
      }),
    ).toBe(
      "pointerdown:save focus:save pointerup:save click:save pointerdown:icon pointerup:icon click:icon",
    );
  });

  it("takes the focus away when it clicks elsewhere", () => {
    expect(
      logOf(form, (page) => {
        page.getElement("input", { id: "name" }).user.click();
        page.getElement("li", { id: "one" }).user.click();
      }),
    ).toBe(
      "pointerdown:name focus:name pointerup:name click:name=z pointerdown:one blur:name pointerup:one click:one",
    );
  });

  it("doesn't click on what is disabled", () => {
    expect(
      logOf(form, (page) => {
        page.getElement("input", { id: "name" }).focus();
        const result = page.getElement("button", { id: "off" }).user.click();
        expect(result).toEqual({ defaultPrevented: false });
        page.getElement("span", { id: "offIcon" }).user.click();
      }),
    ).toBe(
      "focus:name pointerdown:off blur:name pointerup:off pointerdown:offIcon pointerup:offIcon",
    );
  });

  it("doesn't give the focus when the code prevents it", () => {
    const { log, page } = preventing("onPointerDown");
    const { user } = page.getElement("button", { id: "save" });
    expect(user.pointerDown()).toEqual({ defaultPrevented: true });
    expect(user.pointerUp()).toEqual({ defaultPrevented: false });
    expect(user.click()).toEqual({ defaultPrevented: false });
    expect(log).not.toContain("focus:save");
    expect(log.filter((event) => event === "click:save")).toHaveLength(2);
  });

  it("checks and unchecks a checkbox", () => {
    expect(
      logOf(form, (page) => {
        const done = page.getElement("checkbox", { id: "done" });
        done.user.click();
        done.user.click();
      }),
    ).toBe(
      "pointerdown:done focus:done pointerup:done click:done=true input:done=true change:done=true pointerdown:done pointerup:done click:done=false input:done=false change:done=false",
    );
  });

  it("checks one radio button of a group, once", () => {
    expect(
      logOf(form, (page) => {
        const blue = page.getElement("radio", { id: "blue" });
        blue.user.click();
        blue.user.click();
        expect(page.getElement("radio", { id: "red" }).checked).toBe(false);
      }),
    ).toBe(
      "pointerdown:blue focus:blue pointerup:blue click:blue=true input:blue=true change:blue=true pointerdown:blue pointerup:blue click:blue=true",
    );
  });

  it("changes nothing when the code prevents the click", () => {
    const { log, page } = preventing("onClick");
    const done = page.getElement("checkbox", { id: "done" });
    const red = page.getElement("radio", { id: "red" });
    const blue = page.getElement("radio", { id: "blue" });
    expect(done.user.click()).toEqual({ defaultPrevented: true });
    blue.user.click();
    expect([done.checked, red.checked, blue.checked]).toEqual([false, true, false]);
    red.checked = false;
    blue.user.click();
    expect([red.checked, blue.checked]).toEqual([false, false]);
    expect(log.filter((event) => /^(input|change)/.test(event))).toEqual([]);
  });

  it("clicks on what contains both ends of a drag", () => {
    expect(
      logOf(form, (page) => {
        page.getElement("li", { id: "one" }).user.pointerDown();
        page.getElement("li", { id: "two" }).user.pointerMove();
        page.user.pointerUp();
        page.user.pointerUp();
      }),
    ).toBe("pointerdown:one pointermove:two pointerup:two click:list pointerup:two");
  });

  it("has several buttons, and only the main one clicks", () => {
    const page = createPage(form);
    const buttons: number[] = [];
    const onClick = vi.fn();
    page.onClick(onClick);
    page.onPointerDown(({ button }) => buttons.push(button));
    page.onPointerMove(({ button }) => buttons.push(button));
    page.onPointerUp(({ button }) => buttons.push(button));
    const { user } = page.getElement("li", { id: "one" });
    user.pointerDown({ button: 2 });
    user.pointerUp({ button: 2 });
    expect(onClick).not.toHaveBeenCalled();
    user.pointerDown({ button: 2 });
    user.pointerUp();
    expect(onClick).not.toHaveBeenCalled();
    user.pointerDown();
    user.pointerUp({ button: 1 });
    expect(onClick).not.toHaveBeenCalled();
    user.pointerMove();
    user.pointerUp();
    expect(buttons).toEqual([2, 2, 2, 0, 0, 1, -1, 0]);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps its position, on the body at first", () => {
    const page = createPage(form);
    const events: Pick<IPagePointerEvent, "clientX" | "clientY" | "target">[] = [];
    const write = ({ clientX, clientY, target }: IPagePointerEvent): void => {
      events.push({ clientX, clientY, target });
    };
    page.onPointerMove(write);
    page.onClick(write);
    const one = page.getElement("li", { id: "one" });
    page.user.pointerMove();
    one.user.pointerMove({ clientX: 5, clientY: 6 });
    page.user.pointerMove({ clientX: 7 });
    one.user.click();
    one.user.click({ clientY: 1 });
    expect(events).toEqual([
      { clientX: 0, clientY: 0, target: page.body },
      { clientX: 5, clientY: 6, target: one },
      { clientX: 7, clientY: 6, target: one },
      { clientX: 7, clientY: 6, target: one },
      { clientX: 7, clientY: 1, target: one },
    ]);
  });

  it("goes back to the body when its element is removed", () => {
    expect(
      logOf(form, (page) => {
        const one = page.getElement("li", { id: "one" });
        one.onPointerDown(() => one.remove());
        one.user.click();
        page.user.pointerMove();
      }),
    ).toBe("pointerdown:one pointerup:body pointermove:body");
  });

  it("holds the modifier keys that the test gives", () => {
    const page = createPage(form);
    const held: string[] = [];
    page.onClick(({ ctrlKey, altKey, shiftKey, metaKey }) => {
      held.push([ctrlKey, altKey, shiftKey, metaKey].map(Number).join(""));
    });
    const { user } = page.getElement("li", { id: "one" });
    user.click();
    user.click({ ctrlKey: true });
    user.click({ altKey: true });
    user.click({ shiftKey: true });
    user.click({ metaKey: true });
    expect(held).toEqual(["0000", "1000", "0100", "0010", "0001"]);
  });

  it("can't reach an element that isn't on the page", () => {
    const page = createPage(form);
    const one = page.getElement("li", { id: "one" });
    one.remove();
    const error = new Error("This li is not on the page: the user can't see it");
    for (const act of ["click", "pointerDown", "pointerMove", "pointerUp"] as const) {
      expect(() => one.user[act]()).toThrow(error);
    }
    expect(() => page.createElement("input").user.press("Enter")).toThrow(
      new Error("This input is not on the page: the user can't see it"),
    );
  });
});

/** A page whose code prevents what the browser does on some events. */
function preventing(method: "onClick" | "onPointerDown"): {
  readonly log: string[];
  readonly page: IManualWebPageProvider;
} {
  const page = createPage(form);
  const log: string[] = [];
  record(log, page);
  recordFocus(log, page.getElement("button", { id: "save" }));
  page[method]((event) => event.preventDefault());
  return { log, page };
}

describe("labels", () => {
  const labels = (body: IInitialElements): IInitialElements =>
    form(body)
      .withElement("label", { id: "forDone", attributes: { for: "done" } })
      .withElement("label", { id: "forName", attributes: { for: "name" } })
      .withElement("label", { id: "forOff", attributes: { for: "off" } })
      .withElement("label", { id: "forList", attributes: { for: "list" } })
      .withElement("label", { id: "forNone", attributes: { for: "none" } })
      .withElement("label", { id: "empty" })
      .withElement("label", { id: "around" }, (around) =>
        around.withElement("b", { id: "bold" }).withElement("checkbox", { id: "inside" }),
      );

  it("send the click to their field", () => {
    expect(
      logOf(labels, (page) => {
        page.getElement("label", { id: "forDone" }).user.click();
        page.getElement("label", { id: "forName" }).user.click();
      }),
    ).toBe(
      "pointerdown:forDone pointerup:forDone click:forDone focus:done click:done=true input:done=true change:done=true pointerdown:forName blur:done pointerup:forName click:forName focus:name click:name=z",
    );
  });

  it("send the click to the field that they contain, once", () => {
    expect(
      logOf(labels, (page) => {
        page.getElement("b", { id: "bold" }).user.click();
        page.getElement("checkbox", { id: "inside" }).user.click();
      }),
    ).toBe(
      "pointerdown:bold pointerup:bold click:bold focus:inside click:inside=true input:inside=true change:inside=true pointerdown:inside pointerup:inside click:inside=false input:inside=false change:inside=false",
    );
  });

  it("do nothing without a field that can be used", () => {
    for (const id of ["forOff", "forList", "forNone", "empty"]) {
      expect(logOf(labels, (page) => page.getElement("label", { id }).user.click())).toBe(
        `pointerdown:${id} pointerup:${id} click:${id}`,
      );
    }
  });

  it("do nothing when the code prevents the click", () => {
    const page = createPage(labels);
    page.onClick((event) => {
      if (event.target.kind === "label") event.preventDefault();
    });
    page.getElement("label", { id: "forDone" }).user.click();
    expect(page.getElement("checkbox", { id: "done" }).checked).toBe(false);
  });
});

describe("the keyboard", () => {
  it("types one character after the other, then leaves the field", () => {
    expect(
      logOf(form, (page) => {
        page.getElement("input", { id: "name" }).user.type("aB");
        page.getElement("button", { id: "save" }).user.click();
      }),
    ).toBe(
      "focus:name keydown:name[a] input:name=za keyup:name[a] keydown:name[B] input:name=zaB keyup:name[B] pointerdown:save change:name=zaB blur:name focus:save pointerup:save click:save",
    );
  });

  it("uses Enter for a new line, which ends the change of an input", () => {
    expect(
      logOf(form, (page) => {
        page.getElement("input", { id: "name" }).user.type("a\n");
        page.getElement("textarea", { id: "notes" }).user.type("b\n");
      }),
    ).toBe(
      "focus:name keydown:name[a] input:name=za keyup:name[a] keydown:name[Enter] change:name=za keyup:name[Enter] blur:name focus:notes keydown:notes[b] input:notes=b keyup:notes[b] keydown:notes[Enter] input:notes=b\n keyup:notes[Enter]",
    );
  });

  it("holds Shift for a capital letter only", () => {
    const page = createPage(form);
    const shifted: boolean[] = [];
    page.onKeyDown(({ shiftKey }) => shifted.push(shiftKey));
    page.getElement("input", { id: "name" }).user.type("aB?");
    expect(shifted).toEqual([false, true, false]);
  });

  it("types whole characters", () => {
    const page = createPage(form);
    const keys: string[] = [];
    page.onKeyDown(({ key }) => keys.push(key));
    const notes = page.getElement("textarea", { id: "notes" });
    notes.user.type("é🎉");
    expect(keys).toEqual(["é", "🎉"]);
    expect(notes.value).toBe("é🎉");
  });

  it("writes nothing when the code prevents the key", () => {
    const page = createPage(form);
    const log: string[] = [];
    record(log, page);
    page.onKeyDown((event) => {
      if (event.key !== "b") event.preventDefault();
    });
    const name = page.getElement("input", { id: "name" });
    name.user.type("ab\n");
    expect(name.value).toBe("zb");
    expect(log.filter((event) => event.startsWith("change"))).toEqual([]);
  });

  it("has no change to finish when the value is the same again", () => {
    const page = createPage(form);
    const onChange = vi.fn();
    page.onChange(onChange);
    const name = page.getElement("input", { id: "name" });
    name.user.type("a");
    name.value = "z";
    name.blur();
    expect(onChange).not.toHaveBeenCalled();
    name.user.type("a");
    name.value = "other";
    name.blur();
    name.focus();
    name.blur();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("follows the focus when a listener moves it", () => {
    const page = createPage(form);
    const name = page.getElement("input", { id: "name" });
    const notes = page.getElement("textarea", { id: "notes" });
    name.onInput(() => notes.focus());
    notes.onInput(() => page.getElement("button", { id: "save" }).focus());
    name.user.type("abc");
    expect([name.value, notes.value]).toEqual(["za", "b"]);
  });

  it("writes nothing in a field that is only read", () => {
    const page = createPage((body) =>
      body.withElement("input", { id: "code", value: "42", attributes: { readonly: "" } }),
    );
    const code = page.getElement("input", { id: "code" });
    const onInput = vi.fn();
    code.onInput(onInput);
    code.user.type("1");
    expect(code.value).toBe("42");
    expect(onInput).not.toHaveBeenCalled();
  });

  it("can't be used on what can't have the focus", () => {
    const page = createPage(form);
    const name = page.getElement("input", { id: "name" });
    name.disabled = true;
    expect(() => name.user.type("a")).toThrow(
      new Error("This input is disabled: the user can't use the keyboard on it"),
    );
    expect(() => page.getElement("li", { id: "one" }).user.press("Enter")).toThrow(
      new Error("This li can't have the focus: the user can't use the keyboard on it"),
    );
    expect(() => page.getElement("textarea", { id: "notes" }).user.type(1 as never)).toThrow(
      new TypeError("The text must be a string, not 1"),
    );
  });

  it("presses the modifiers first, on the element with the focus or the body", () => {
    const page = createPage(form);
    const log: string[] = [];
    const write =
      (type: string) =>
      (event: Parameters<Parameters<typeof page.onKeyUp>[0]>[0]): void => {
        const held = (["ctrlKey", "altKey", "shiftKey", "metaKey"] as const).filter(
          (key) => event[key],
        );
        log.push(`${type} ${event.target.id || event.target.kind} ${event.key} ${held.join("+")}`);
        expect(event.repeat).toBe(false);
      };
    page.onKeyDown(write("down"));
    page.onKeyUp(write("up"));
    page.user.press("Control+Alt+Shift+K");
    page.getElement("input", { id: "name" }).user.press("Space");
    page.user.press("Meta+7");
    expect(log).toEqual([
      "down body Control ctrlKey",
      "down body Alt ctrlKey+altKey",
      "down body Shift ctrlKey+altKey+shiftKey",
      "down body K ctrlKey+altKey+shiftKey",
      "up body K ctrlKey+altKey+shiftKey",
      "up body Shift ctrlKey+altKey",
      "up body Alt ctrlKey",
      "up body Control ",
      "down name   ",
      "up name   ",
      "down name Meta metaKey",
      "down name 7 metaKey",
      "up name 7 metaKey",
      "up name Meta ",
    ]);
    expect(page.getElement("input", { id: "name" }).value).toBe("z");
  });

  it("gives the name of the key, in lower case for a letter without Shift", () => {
    const page = createPage(form);
    const keys: string[] = [];
    page.onKeyUp(({ key }) => keys.push(key));
    for (const shortcut of ["S", "F1", "Enter"] as const) page.user.press(shortcut);
    expect(keys).toEqual(["s", "F1", "Enter"]);
  });

  it("says whether the code prevented the key", () => {
    const page = createPage(form);
    page.onKeyDown("Control+S", (event) => event.preventDefault());
    expect(page.user.press("Control+S")).toEqual({ defaultPrevented: true });
    expect(page.user.press("S")).toEqual({ defaultPrevented: false });
    expect(() => page.user.press("control+s" as "S")).toThrow(TypeError);
    expect(() => page.getElement("input", { id: "name" }).user.press("s" as "S")).toThrow(
      TypeError,
    );
  });

  it.each([
    ["pc", "Control+S"],
    ["mac", "Meta+S"],
  ] as const)("has the main modifier of a %s", (keyboard, main) => {
    const page = createWebPageProvider()
      .asManual((manual) => manual.withKeyboard("pc").withKeyboard(keyboard))
      .create();
    const shortcuts: Shortcut[] = ["ControlOrMeta+S", "Control+S", "Meta+S", "S"];
    const expected = ["ControlOrMeta+S", main];
    expect(countShortcuts(page, shortcuts, () => page.user.press(main))).toEqual(expected);
    expect(countShortcuts(page, shortcuts, () => page.user.press("ControlOrMeta+S"))).toEqual(
      expected,
    );
  });
});

describe("a disabled group", () => {
  const groups = (body: IInitialElements): IInitialElements =>
    body
      .withElement("fieldset", { id: "off", disabled: true }, (off) =>
        off
          .withElement("legend", {}, (legend) => legend.withElement("button", { id: "first" }))
          .withElement("legend", {}, (legend) => legend.withElement("button", { id: "second" }))
          .withElement("p", {}, (text) => text.withElement("input", { id: "name" }))
          .withElement("fieldset", {}, (inside) =>
            inside.withElement("legend", {}, (legend) =>
              legend.withElement("button", { id: "in" }),
            ),
          ),
      )
      .withElement("fieldset", {}, (on) => on.withElement("button", { id: "on" }))
      .withElement("fieldset", { disabled: true }, (off) =>
        off.withElement("checkbox", { id: "done" }).withElement("p", { id: "text" }),
      );

  it.each(["first", "on"])("lets the user click on the button %j", (id) => {
    expect(logOf(groups, (page) => page.getElement("button", { id }).user.click())).toBe(
      `pointerdown:${id} focus:${id} pointerup:${id} click:${id}`,
    );
  });

  it("has no click nor focus on the fields inside, but on the others elements", () => {
    const log = logOf(groups, (page) => {
      page.getElement("button#second").user.click();
      page.getElement("button#in").user.click();
      page.getElement("checkbox#done").user.click();
      page.getElement("p#text").user.click();
      expect(page.getElement("checkbox#done").checked).toBe(false);
      expect(page.getElement("checkbox#done").disabled).toBe(false);
      expect(() => page.getElement("input#name").user.type("a")).toThrow(
        "This input is disabled: the user can't use the keyboard on it",
      );
    });
    expect(log).not.toMatch(/focus|click:(?!text)/);
    expect(log).toContain("click:text");
  });

  it("lets the user use its fields once it is enabled", () => {
    const page = createPage(groups);
    page.getElement("fieldset#off").disabled = false;
    page.getElement("input#name").user.type("a");
    expect(page.getElement("input#name").value).toBe("a");
  });

  it("has options that the user can't choose", () => {
    const page = createPage((body) =>
      body.withElement("select", { id: "city" }, (city) =>
        city
          .withElement("option", { value: "a" })
          .withElement("optgroup", { id: "group", disabled: true }, (group) =>
            group.withElement("option", { value: "b" }),
          ),
      ),
    );
    const city = page.getElement("select#city");
    expect(() => city.user.selectOption("b")).toThrow('This select has no option "b"');
    page.getElement("optgroup#group").disabled = false;
    city.user.selectOption("b");
    expect(city.value).toBe("b");
  });
});

describe("selectOption", () => {
  const countries = (body: IInitialElements): IInitialElements =>
    body.withElement("select", { id: "country", value: "BE" }, (country) =>
      country
        .withElement("option", { textContent: "FR" })
        .withElement("option", { textContent: "BE" })
        .withElement("option", { textContent: "XX", disabled: true }),
    );

  it("chooses another option", () => {
    expect(
      logOf(countries, (page) => {
        const country = page.getElement("select", { id: "country" });
        expect(country.value).toBe("BE");
        country.user.selectOption("BE");
        country.user.selectOption("FR");
        expect(country.value).toBe("FR");
      }),
    ).toBe("focus:country input:country=FR change:country=FR");
  });

  it("can't choose what isn't there or is disabled", () => {
    const page = createPage(countries);
    const country = page.getElement("select", { id: "country" });
    expect(() => country.user.selectOption("NL")).toThrow(
      new Error('This select has no option "NL" that the user can choose'),
    );
    expect(() => country.user.selectOption("XX")).toThrow(/has no option "XX"/);
    country.disabled = true;
    expect(() => country.user.selectOption("FR")).toThrow(/^This select is disabled/);
  });
});

describe("events", () => {
  it("go to the parents, then to the page, until one stops them", () => {
    const page = createPage(form);
    const log: string[] = [];
    const one = page.getElement("li", { id: "one" });
    const list = page.getElement("ul", { id: "list" });
    page.onClick(() => log.push("page"));
    page.body.onClick(() => log.push("body"));
    list.onClick(({ target }) => log.push(`list, from ${target.id}`));
    one.onClick(() => log.push("one"));
    one.user.click();
    expect(log).toEqual(["one", "list, from one", "body", "page"]);
    log.length = 0;
    list.onClick((event) => event.stopPropagation());
    list.onClick(() => log.push("list again"));
    one.user.click();
    expect(log).toEqual(["one", "list, from one", "list again"]);
  });

  it("go on when their element is removed on the way", () => {
    const page = createPage(form);
    const onClick = vi.fn();
    page.onClick(onClick);
    const one = page.getElement("li", { id: "one" });
    one.onClick(() => one.remove());
    one.user.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("call the listeners of when they were sent, but for the disposed ones", () => {
    const page = createPage(form);
    const log: string[] = [];
    page.onClick(() => {
      log.push("first");
      second.dispose();
      page.onClick(() => log.push("late"));
    });
    const second = page.onClick(() => log.push("second"));
    page.body.user.click();
    expect(log).toEqual(["first"]);
  });

  it("give the errors of a listener to the test", () => {
    const page = createPage(form);
    page.onClick(() => {
      throw new RangeError("wrong");
    });
    expect(() => page.body.user.click()).toThrow(new RangeError("wrong"));
  });

  it("send no focus event to what a listener removes or disables", () => {
    const page = createPage(form);
    const log: string[] = [];
    const name = page.getElement("input", { id: "name" });
    const save = page.getElement("button", { id: "save" });
    recordFocus(log, name, save);
    name.focus();
    name.onBlur(() => save.remove());
    save.focus();
    expect(log).toEqual(["focus:name", "blur:name"]);
    name.focus();
    name.disabled = true;
    page.getElement("textarea", { id: "notes" }).focus();
    expect(log).toEqual(["focus:name", "blur:name", "focus:name"]);
  });
});

describe("the manual builder", () => {
  it("starts with an empty page", () => {
    const page = createWebPageProvider().asManual().create();
    expect(page.body.textContent).toBe("");
    expect(page.body.getElements("div")).toEqual([]);
  });

  it("gives a user to every element, wherever it comes from", () => {
    const page = createPage(form);
    const one = page.getElement("li", { id: "one" });
    const added = page.createElement("li");
    page.body.append(added);
    const users = [
      page.body.user,
      one.user,
      one.closest("ul")?.user,
      page.getElement("ul", { id: "list" }).getElements("li")[1].user,
      page.getElement("li", { id: "two" }).user,
      added.user,
    ];
    for (const user of users) expect(user?.click()).toEqual({ defaultPrevented: false });
    expect(one.user).not.toHaveProperty("type");
    expect(one.user).not.toHaveProperty("selectOption");
    expect(page.getElement("input", { id: "name" }).user).not.toHaveProperty("selectOption");
  });

  it("creates pages that share nothing", () => {
    const builder = createWebPageProvider().asManual((manual) => manual.withInitialBody(form));
    const [first, second] = [builder.create(), builder.create()];
    first.getElement("ul", { id: "list" }).remove();
    expect(second.getElements("li")).toHaveLength(2);
  });

  it("keeps the options of when it was called, and the last body", () => {
    let kept: IInitialElements | undefined;
    const builder = createWebPageProvider().asManual((manual) =>
      manual.withInitialBody(form).withInitialBody((body) => {
        kept = body;
        return body.withElement("p", { id: "only" });
      }),
    );
    kept?.withElement("p");
    const page = builder.create();
    expect(page.getElements("p")).toHaveLength(1);
    expect(page.getElements("li")).toEqual([]);
  });

  it("refuses an id used twice, or a list without its value, when creating the page", () => {
    const twice = createWebPageProvider().asManual((manual) =>
      manual.withInitialBody((body) =>
        body
          .withElement("p", { id: "a" })
          .withElement("ul", {}, (list) => list.withElement("li", { id: "a" })),
      ),
    );
    expect(() => twice.create()).toThrow(new TypeError('Two elements have the id "a"'));
    expect(() => createPage((body) => body.withElement("select", { value: "x" }))).toThrow(
      new TypeError('This select has no option "x"'),
    );
  });

  it("refuses a wrong function or keyboard", () => {
    const builder = createWebPageProvider();
    expect(() => builder.asManual("mac" as never)).toThrow(
      new TypeError('asManual() takes a function, e.g. (manual) => manual.withKeyboard("mac")'),
    );
    expect(() => builder.asManual(() => undefined as never)).toThrow(
      new TypeError(
        'asManual() needs its function to return what it was given, e.g. (manual) => manual.withKeyboard("mac")',
      ),
    );
    expect(() => builder.asManual((manual) => manual.withKeyboard("Mac" as "mac"))).toThrow(
      new TypeError('The keyboard must be "pc" or "mac", not "Mac"'),
    );
    expect(() => builder.asManual((manual) => manual.withInitialBody(undefined as never))).toThrow(
      new TypeError(
        'withInitialBody() takes a function, e.g. (body) => body.withElement("button", { id: "save" })',
      ),
    );
  });

  it.each<[string, (body: IInitialElements) => unknown]>([
    ["A page has only one body", (body) => body.withElement("body" as "p")],
    ['There is no kind of element "svg"', (body) => body.withElement("svg" as "p")],
    ['The options of an element must be an object, not "a"', (b) => b.withElement("p", "a" as {})],
    ['The kind "p" has no option value', (body) => body.withElement("p", { value: "a" } as {})],
    [
      'The kind "input" has no option checked',
      (body) => body.withElement("input", { checked: true } as {}),
    ],
    [
      'The kind "li" has no option disabled',
      (body) => body.withElement("li", { disabled: true } as {}),
    ],
    [
      'The kind "checkbox" has no option value',
      (b) => b.withElement("checkbox", { value: "a" } as {}),
    ],
    [
      "The option textContent must be a string, not 1",
      (body) => body.withElement("p", { textContent: 1 as never }),
    ],
    [
      "The option value must be a string, not 1",
      (body) => body.withElement("input", { value: 1 as never }),
    ],
    [
      'The option id must be a string that isn\'t empty, not ""',
      (b) => b.withElement("p", { id: "" }),
    ],
    [
      'A class must be a string without spaces, not "a b"',
      (body) => body.withElement("p", { classNames: ["a b"] }),
    ],
    [
      "The attribute title must be a string, not 1",
      (body) => body.withElement("p", { attributes: { title: 1 as never } }),
    ],
    [
      "Use the option id, not the attribute id",
      (body) => body.withElement("p", { attributes: { ID: "a" } }),
    ],
    [
      "Use the option classNames, not the attribute class",
      (body) => body.withElement("p", { attributes: { class: "a" } }),
    ],
    [
      "Use the option value, not the attribute value",
      (body) => body.withElement("input", { attributes: { value: "a" } }),
    ],
    [
      "Use the option checked, not the attribute checked",
      (body) => body.withElement("radio", { attributes: { checked: "" } }),
    ],
    [
      "Use the option disabled, not the attribute disabled",
      (body) => body.withElement("input", { attributes: { disabled: "" } }),
    ],
    [
      'Use the kind "checkbox" or "radio", not the attribute type',
      (body) => body.withElement("input", { attributes: { type: "Radio" } }),
    ],
    [
      'Use the kind "checkbox" or "radio", not the attribute type',
      (body) => body.withElement("checkbox", { attributes: { type: "text" } }),
    ],
    [
      'Use the kind "checkbox" or "radio", not the attribute type',
      (body) => body.withElement("radio", { attributes: { type: "text" } }),
    ],
    [
      'The type of this input is already "number"',
      (body) => body.withElement("input[type='number']", { attributes: { type: "text" } }),
    ],
    [
      'withElement() takes a function, e.g. (list) => list.withElement("li", { textContent: "Buy bread" })',
      (body) => body.withElement("ul", {}, null as never),
    ],
  ])("refuses a wrong element: %s", (message, configure) => {
    expect(() =>
      createWebPageProvider().asManual((manual) =>
        manual.withInitialBody((body) => {
          configure(body);
          return body;
        }),
      ),
    ).toThrow(new TypeError(message));
  });

  it("has inputs with a type", () => {
    const page = createPage((body) =>
      body
        .withElement("input[type='number']", { id: "age", value: "18", attributes: { min: "1" } })
        .withElement('input[type="date"]', { id: "birth", disabled: true }),
    );
    const age = page.getElement("input#age[type='number']");
    expect([age.type, age.min, age.value]).toEqual(["number", 1, "18"]);
    age.user.type("0");
    expect(age.value).toBe("180");
    expect(page.getElement("input#birth[type='date']").disabled).toBe(true);
  });

  it("writes the options as HTML does", () => {
    const page = createPage((body) =>
      body
        .withElement("input", { id: "a", value: "v", attributes: { type: "email" } })
        .withElement("button", {
          id: "b",
          value: "send",
          disabled: false,
          attributes: { type: "submit" },
        })
        .withElement("option", { id: "c", value: "w" })
        .withElement("textarea", { id: "d", value: "x" }),
    );
    const input = page.getElement("input", { id: "a" });
    expect([input.getAttribute("type"), input.getAttribute("value")]).toEqual(["email", "v"]);
    expect(input.getAttribute("class")).toBeUndefined();
    const button = page.getElement("button", { id: "b" });
    expect([button.disabled, button.getAttribute("type")]).toEqual([false, "submit"]);
    expect(page.getElement("option", { id: "c" }).getAttribute("value")).toBe("w");
    expect(page.getElement("textarea", { id: "d" }).value).toBe("x");
    for (const name of ["type", "class", "disabled"]) {
      expect(page.getElement("textarea", { id: "d" }).getAttribute(name)).toBeUndefined();
    }
  });

  it("can disable each kind of field, and writes the lines of a text area as the DOM does", () => {
    const kinds = ["button", "checkbox", "input", "option", "radio", "select", "textarea"] as const;
    const page = createPage((body) =>
      kinds
        .reduce((all, kind) => all.withElement(kind, { id: kind, disabled: true }), body)
        .withElement("textarea", { id: "lines", value: "a\r\nb" }),
    );
    for (const kind of kinds) expect(page.getElement(kind, { id: kind }).disabled).toBe(true);
    expect(page.getElement("textarea", { id: "lines" }).value).toBe("a\nb");
  });
});
