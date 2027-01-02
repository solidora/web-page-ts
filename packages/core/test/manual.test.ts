import { describe, expect, it, vi } from "vite-plus/test";
import {
  createWebPageProvider,
  type IContentBuilder,
  type IKeyEvent,
  type IManualWebPageProvider,
  type IPointerEvent,
  type Shortcut,
} from "../src/deterministic.ts";
import { attributeOf } from "./raw.ts";
import { countShortcuts } from "./shortcuts.ts";
import { record } from "./record.ts";
import { recordFocus } from "./record-focus.ts";

const createPage = (
  configure: (body: IContentBuilder) => IContentBuilder,
): IManualWebPageProvider =>
  createWebPageProvider()
    .asManual((manual) => manual.withInitialBody(configure))
    .create();

/** Acts on a page, and gives what happened, the focus of its controls included. */
function logOf(
  configure: (body: IContentBuilder) => IContentBuilder,
  act: (page: IManualWebPageProvider) => void,
): string {
  const page = createPage(configure);
  const log: string[] = [];
  record(log, page);
  recordFocus(
    log,
    ...page.body.getAll("input"),
    ...page.body.getAll("textarea"),
    ...page.body.getAll("select"),
    ...page.body.getAll("button"),
    ...page.body.getAll("checkbox"),
    ...page.body.getAll("radio"),
  );
  act(page);
  return log.join(" ");
}

const form = (body: IContentBuilder): IContentBuilder =>
  body
    .with("input", { id: "name", value: "z" })
    .with("textarea", { id: "notes" })
    .with("button", { id: "save" }, (save) => save.with("span", { id: "icon" }))
    .with("button", { id: "off", disabled: true }, (off) => off.with("span", { id: "offIcon" }))
    .with("checkbox", { id: "done" })
    .with("radio", { id: "red", checked: true, name: "color" })
    .with("radio", { id: "blue", name: "color" })
    .with("ul", { id: "list" }, (list) => list.with("li", { id: "one" }).with("li", { id: "two" }));

// The expected events are those that Chrome 137 and Firefox 141 both send for the same actions.
describe("the pointer", () => {
  it("clicks, which gives the focus", () => {
    expect(
      logOf(form, (page) => {
        page.get("button#save").actor.click();
        page.get("span#icon").actor.click();
      }),
    ).toBe(
      "pointerdown:save focus:save pointerup:save click:save pointerdown:icon pointerup:icon click:icon",
    );
  });

  it("takes the focus away when it clicks elsewhere", () => {
    expect(
      logOf(form, (page) => {
        page.get("input#name").actor.click();
        page.get("li#one").actor.click();
      }),
    ).toBe(
      "pointerdown:name focus:name pointerup:name click:name=z pointerdown:one blur:name pointerup:one click:one=undefined",
    );
  });

  it("doesn't click on what is disabled", () => {
    expect(
      logOf(form, (page) => {
        page.get("input#name").focus();
        const result = page.get("button#off").actor.click();
        expect(result).toEqual({ isBrowserActionSkipped: false });
        page.get("span#offIcon").actor.click();
      }),
    ).toBe(
      "focus:name pointerdown:off blur:name pointerup:off pointerdown:offIcon pointerup:offIcon",
    );
  });

  it("doesn't give the focus when the code prevents it", () => {
    const { log, page } = preventing("pointerDown");
    const { actor } = page.get("button#save");
    expect(actor.pointerDown()).toEqual({ isBrowserActionSkipped: true });
    expect(actor.pointerUp()).toEqual({ isBrowserActionSkipped: false });
    expect(actor.click()).toEqual({ isBrowserActionSkipped: false });
    expect(log).not.toContain("focus:save");
    expect(log.filter((event) => event === "click:save")).toHaveLength(2);
  });

  it("checks and unchecks a checkbox", () => {
    expect(
      logOf(form, (page) => {
        const done = page.get("checkbox#done");
        done.actor.click();
        done.actor.click();
      }),
    ).toBe(
      "pointerdown:done focus:done pointerup:done click:done=true input:done=true change:done=true pointerdown:done pointerup:done click:done=false input:done=false change:done=false",
    );
  });

  it("checks one radio button of a group, once", () => {
    expect(
      logOf(form, (page) => {
        const blue = page.get("radio#blue");
        blue.actor.click();
        blue.actor.click();
        expect(page.get("radio#red").checked).toBe(false);
      }),
    ).toBe(
      "pointerdown:blue focus:blue pointerup:blue click:blue=true input:blue=true change:blue=true pointerdown:blue pointerup:blue click:blue=true",
    );
  });

  it("changes nothing when the code prevents the click", () => {
    const { log, page } = preventing("click");
    const done = page.get("checkbox#done");
    const red = page.get("radio#red");
    const blue = page.get("radio#blue");
    expect(done.actor.click()).toEqual({ isBrowserActionSkipped: true });
    blue.actor.click();
    expect([done.checked, red.checked, blue.checked]).toEqual([false, true, false]);
    red.checked = false;
    blue.actor.click();
    expect([red.checked, blue.checked]).toEqual([false, false]);
    expect(log.filter((event) => /^(input|change)/.test(event))).toEqual([]);
  });

  it("clicks on what contains both ends of a drag", () => {
    expect(
      logOf(form, (page) => {
        page.get("li#one").actor.pointerDown();
        page.get("li#two").actor.pointerMove();
        page.actor.pointerUp();
        page.actor.pointerUp();
      }),
    ).toBe("pointerdown:one pointermove:two pointerup:two click:list pointerup:two");
  });

  it("has several buttons, and only the main one clicks", () => {
    const page = createPage(form);
    const buttons: unknown[] = [];
    const onClick = vi.fn();
    page.body.on({ event: "click", do: onClick });
    page.body.on({
      event: "pointerDown",
      do: ({ button, buttonNumber }) => buttons.push(button, buttonNumber),
    });
    page.body.on({
      event: "pointerMove",
      do: ({ button, buttonNumber }) => buttons.push(button, buttonNumber),
    });
    page.body.on({
      event: "pointerUp",
      do: ({ button, buttonNumber }) => buttons.push(button, buttonNumber),
    });
    const { actor } = page.get("li#one");
    actor.pointerDown({ button: "secondary" });
    actor.pointerUp({ button: "secondary" });
    expect(onClick).not.toHaveBeenCalled();
    actor.pointerDown({ button: "secondary" });
    actor.pointerUp();
    expect(onClick).not.toHaveBeenCalled();
    actor.pointerDown();
    actor.pointerUp({ button: "extra", buttonNumber: 5 });
    expect(onClick).not.toHaveBeenCalled();
    actor.pointerMove();
    actor.pointerUp();
    const secondary = ["secondary", 3];
    const primary = ["primary", 1];
    expect(buttons).toEqual([
      ...[secondary, secondary, secondary, primary, primary, ["extra", 5]].flat(),
      undefined,
      undefined,
      ...primary,
    ]);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps its position, on the body at first", () => {
    const page = createPage(form);
    const events: Pick<IPointerEvent, "position" | "triggeringElement">[] = [];
    const write = ({ position, triggeringElement }: IPointerEvent): void => {
      events.push({ position, triggeringElement });
    };
    page.body.on({ event: "pointerMove", do: write });
    page.body.on({ event: "click", do: write });
    const one = page.get("li#one");
    page.actor.pointerMove();
    one.actor.pointerMove({ position: { x: 5, y: 6 } });
    page.actor.pointerMove({ position: { x: 7 } });
    one.actor.click();
    one.actor.click({ position: { y: 1 } });
    expect(events).toEqual([
      { position: { x: 0, y: 0 }, triggeringElement: page.body },
      { position: { x: 5, y: 6 }, triggeringElement: one },
      { position: { x: 7, y: 6 }, triggeringElement: one },
      { position: { x: 7, y: 6 }, triggeringElement: one },
      { position: { x: 7, y: 1 }, triggeringElement: one },
    ]);
  });

  it("goes back to the body when its element is removed", () => {
    expect(
      logOf(form, (page) => {
        const one = page.get("li#one");
        one.on({ event: "pointerDown", do: () => one.remove() });
        one.actor.click();
        page.actor.pointerMove();
      }),
    ).toBe("pointerdown:one pointerup:body pointermove:body");
  });

  it("holds the modifier keys that the test gives", () => {
    const page = createPage(form);
    const held: string[] = [];
    page.body.on({
      event: "click",
      do: ({ modifiers: { control, alt, shift, meta } }) => {
        held.push([control, alt, shift, meta].map(Number).join(""));
      },
    });
    const { actor } = page.get("li#one");
    actor.click();
    actor.click({ modifiers: { control: true } });
    actor.click({ modifiers: { alt: true } });
    actor.click({ modifiers: { shift: true } });
    actor.click({ modifiers: { meta: true } });
    expect(held).toEqual(["0000", "1000", "0100", "0010", "0001"]);
  });

  it("can't reach an element that isn't on the page", () => {
    const page = createPage(form);
    const one = page.get("li#one");
    one.remove();
    const error = new Error("This li is not on the page: the actor can't see it");
    for (const act of ["click", "pointerDown", "pointerMove", "pointerUp"] as const) {
      expect(() => one.actor[act]()).toThrow(error);
    }
    expect(() => page.create("input").actor.press("Enter")).toThrow(
      new Error("This input is not on the page: the actor can't see it"),
    );
  });
});

/** A page whose code prevents what the browser does on some events. */
function preventing(event: "click" | "pointerDown"): {
  readonly log: string[];
  readonly page: IManualWebPageProvider;
} {
  const page = createPage(form);
  const log: string[] = [];
  record(log, page);
  recordFocus(log, page.get("button#save"));
  page.body.on({ event, do: (one: IPointerEvent) => one.skipBrowserAction() });
  return { log, page };
}

describe("labels", () => {
  const labels = (body: IContentBuilder): IContentBuilder =>
    form(body)
      .with("label", { id: "forDone", for: "done" })
      .with("label", { id: "forName", for: "name" })
      .with("label", { id: "forOff", for: "off" })
      .with("label", { id: "forList", for: "list" })
      .with("label", { id: "forNone", for: "none" })
      .with("label", { id: "empty" })
      .with("label", { id: "around" }, (around) =>
        around.with("b", { id: "bold" }).with("checkbox", { id: "inside" }),
      );

  it("send the click to their field", () => {
    expect(
      logOf(labels, (page) => {
        page.get("label#forDone").actor.click();
        page.get("label#forName").actor.click();
      }),
    ).toBe(
      "pointerdown:forDone pointerup:forDone click:forDone focus:done click:done=true input:done=true change:done=true pointerdown:forName blur:done pointerup:forName click:forName focus:name click:name=z",
    );
  });

  it("send the click to the field that they contain, once", () => {
    expect(
      logOf(labels, (page) => {
        page.get("b#bold").actor.click();
        page.get("checkbox#inside").actor.click();
      }),
    ).toBe(
      "pointerdown:bold pointerup:bold click:bold focus:inside click:inside=true input:inside=true change:inside=true pointerdown:inside pointerup:inside click:inside=false input:inside=false change:inside=false",
    );
  });

  it("do nothing without a field that can be used", () => {
    for (const id of ["forOff", "forList", "forNone", "empty"]) {
      expect(logOf(labels, (page) => page.get("label", { id }).actor.click())).toBe(
        `pointerdown:${id} pointerup:${id} click:${id}`,
      );
    }
  });

  it("do nothing when the code prevents the click", () => {
    const page = createPage(labels);
    page.body.on({
      event: "click",
      do: (event) => {
        if (event.triggeringElement.kind === "label") event.skipBrowserAction();
      },
    });
    page.get("label#forDone").actor.click();
    expect(page.get("checkbox#done").checked).toBe(false);
  });
});

describe("the keyboard", () => {
  it("types one character after the other, then leaves the field", () => {
    expect(
      logOf(form, (page) => {
        page.get("input#name").actor.type("aB");
        page.get("button#save").actor.click();
      }),
    ).toBe(
      "focus:name keydown:name[a] input:name=za keyup:name[a] keydown:name[B] input:name=zaB keyup:name[B] pointerdown:save change:name=zaB blur:name focus:save pointerup:save click:save",
    );
  });

  it("uses Enter for a new line, which ends the change of an input", () => {
    expect(
      logOf(form, (page) => {
        page.get("input#name").actor.type("a\n");
        page.get("textarea#notes").actor.type("b\n");
      }),
    ).toBe(
      "focus:name keydown:name[a] input:name=za keyup:name[a] keydown:name[Enter] change:name=za keyup:name[Enter] blur:name focus:notes keydown:notes[b] input:notes=b keyup:notes[b] keydown:notes[Enter] input:notes=b\n keyup:notes[Enter]",
    );
  });

  it("holds Shift for a capital letter only", () => {
    const page = createPage(form);
    const shifted: boolean[] = [];
    page.body.on({ event: "keyDown", do: ({ modifiers }) => shifted.push(modifiers.shift) });
    page.get("input#name").actor.type("aB?");
    expect(shifted).toEqual([false, true, false]);
  });

  it("types whole characters", () => {
    const page = createPage(form);
    const keys: string[] = [];
    page.body.on({ event: "keyDown", do: ({ key }) => keys.push(key) });
    const notes = page.get("textarea#notes");
    notes.actor.type("é🎉");
    expect(keys).toEqual(["é", "🎉"]);
    expect(notes.value).toBe("é🎉");
  });

  it("writes nothing when the code prevents the key", () => {
    const page = createPage(form);
    const log: string[] = [];
    record(log, page);
    page.body.on({
      event: "keyDown",
      do: (event) => {
        if (event.key !== "b") event.skipBrowserAction();
      },
    });
    const name = page.get("input#name");
    name.actor.type("ab\n");
    expect(name.value).toBe("zb");
    expect(log.filter((event) => event.startsWith("change"))).toEqual([]);
  });

  it("has no change to finish when the value is the same again", () => {
    const page = createPage(form);
    const onChange = vi.fn();
    page.body.on({ event: "valueChanged", do: onChange });
    const name = page.get("input#name");
    name.actor.type("a");
    name.value = "z";
    name.unfocus();
    expect(onChange).not.toHaveBeenCalled();
    name.actor.type("a");
    name.value = "other";
    name.unfocus();
    name.focus();
    name.unfocus();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("follows the focus when a listener moves it", () => {
    const page = createPage(form);
    const name = page.get("input#name");
    const notes = page.get("textarea#notes");
    name.on({ event: "valueChanging", do: () => notes.focus() });
    notes.on({ event: "valueChanging", do: () => page.get("button#save").focus() });
    name.actor.type("abc");
    expect([name.value, notes.value]).toEqual(["za", "b"]);
  });

  it("writes nothing in a field that is only read", () => {
    const page = createPage((body) =>
      body.with("input", { id: "code", value: "42", readonly: true }),
    );
    const code = page.get("input#code");
    const onInput = vi.fn();
    code.on({ event: "valueChanging", do: onInput });
    code.actor.type("1");
    expect(code.value).toBe("42");
    expect(onInput).not.toHaveBeenCalled();
  });

  it("can't be used on what can't have the focus", () => {
    const page = createPage(form);
    const name = page.get("input#name");
    name.disabled = true;
    expect(() => name.actor.type("a")).toThrow(
      new Error("This input is disabled: the actor can't use the keyboard on it"),
    );
    expect(() => page.get("li#one").actor.press("Enter")).toThrow(
      new Error("This li can't have the focus: the actor can't use the keyboard on it"),
    );
    expect(() => page.get("textarea#notes").actor.type(1 as never)).toThrow(
      new TypeError("The text must be a string, not 1"),
    );
  });

  it("presses the modifiers first, on the element with the focus or the body", () => {
    const page = createPage(form);
    const log: string[] = [];
    const write =
      (type: string) =>
      (event: IKeyEvent): void => {
        const held = (["control", "alt", "shift", "meta"] as const).filter(
          (key) => event.modifiers[key],
        );
        log.push(
          `${type} ${event.triggeringElement.id || event.triggeringElement.kind} ${event.key} ${held.join("+")}`,
        );
        expect(event.isRepeated).toBe(false);
      };
    page.body.on({ event: "keyDown", do: write("down") });
    page.body.on({ event: "keyUp", do: write("up") });
    page.actor.press("Control+Alt+Shift+K");
    page.get("input#name").actor.press("Space");
    page.actor.press("Meta+7");
    expect(log).toEqual([
      "down body Control control",
      "down body Alt control+alt",
      "down body Shift control+alt+shift",
      "down body K control+alt+shift",
      "up body K control+alt+shift",
      "up body Shift control+alt",
      "up body Alt control",
      "up body Control ",
      "down name   ",
      "up name   ",
      "down name Meta meta",
      "down name 7 meta",
      "up name 7 meta",
      "up name Meta ",
    ]);
    expect(page.get("input#name").value).toBe("z");
  });

  it("gives the name of the key, in lower case for a letter without Shift", () => {
    const page = createPage(form);
    const keys: string[] = [];
    page.body.on({ event: "keyUp", do: ({ key }) => keys.push(key) });
    for (const shortcut of ["S", "F1", "Enter"] as const) page.actor.press(shortcut);
    expect(keys).toEqual(["s", "F1", "Enter"]);
  });

  it("says whether the code prevented the key", () => {
    const page = createPage(form);
    page.body.on({ event: "keyDown", key: "Control+S", do: (event) => event.skipBrowserAction() });
    expect(page.actor.press("Control+S")).toEqual({ isBrowserActionSkipped: true });
    expect(page.actor.press("S")).toEqual({ isBrowserActionSkipped: false });
    expect(() => page.actor.press("control+s" as "S")).toThrow(TypeError);
    expect(() => page.get("input#name").actor.press("s" as "S")).toThrow(TypeError);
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
    expect(countShortcuts(page, shortcuts, () => page.actor.press(main))).toEqual(expected);
    expect(countShortcuts(page, shortcuts, () => page.actor.press("ControlOrMeta+S"))).toEqual(
      expected,
    );
  });
});

describe("a disabled group", () => {
  const groups = (body: IContentBuilder): IContentBuilder =>
    body
      .with("fieldset", { id: "off", disabled: true }, (off) =>
        off
          .with("legend", (legend) => legend.with("button", { id: "first" }))
          .with("legend", (legend) => legend.with("button", { id: "second" }))
          .with("p", (text) => text.with("input", { id: "name" }))
          .with("fieldset", (inside) =>
            inside.with("legend", (legend) => legend.with("button", { id: "in" })),
          ),
      )
      .with("fieldset", (on) => on.with("button", { id: "on" }))
      .with("fieldset", { disabled: true }, (off) =>
        off.with("checkbox", { id: "done" }).with("p", { id: "text" }),
      );

  it.each(["first", "on"])("lets the actor click on the button %j", (id) => {
    expect(logOf(groups, (page) => page.get("button", { id }).actor.click())).toBe(
      `pointerdown:${id} focus:${id} pointerup:${id} click:${id}`,
    );
  });

  it("has no click nor focus on the fields inside, but on the others elements", () => {
    const log = logOf(groups, (page) => {
      page.get("button#second").actor.click();
      page.get("button#in").actor.click();
      page.get("checkbox#done").actor.click();
      page.get("p#text").actor.click();
      expect(page.get("checkbox#done").checked).toBe(false);
      expect(page.get("checkbox#done").disabled).toBe(false);
      expect(() => page.get("input#name").actor.type("a")).toThrow(
        "This input is disabled: the actor can't use the keyboard on it",
      );
    });
    expect(log).not.toMatch(/focus|click:(?!text)/);
    expect(log).toContain("click:text");
  });

  it("lets the actor use its fields once it is enabled", () => {
    const page = createPage(groups);
    page.get("fieldset#off").disabled = false;
    page.get("input#name").actor.type("a");
    expect(page.get("input#name").value).toBe("a");
  });

  it("has options that the actor can't choose", () => {
    const page = createPage((body) =>
      body.with("select", { id: "city" }, (city) =>
        city
          .with("option", { value: "a" })
          .with("optgroup", { id: "group", disabled: true }, (group) =>
            group.with("option", { value: "b" }),
          ),
      ),
    );
    const city = page.get("select#city");
    expect(() => city.actor.selectOption("b")).toThrow('This select has no option "b"');
    page.get("optgroup#group").disabled = false;
    city.actor.selectOption("b");
    expect(city.value).toBe("b");
  });
});

describe("selectOption", () => {
  const countries = (body: IContentBuilder): IContentBuilder =>
    body.with("select", { id: "country", value: "BE" }, (country) =>
      country
        .with("option", (option) => option.withText("FR"))
        .with("option", (option) => option.withText("BE"))
        .with("option", { disabled: true }, (option) => option.withText("XX")),
    );

  it("chooses another option", () => {
    expect(
      logOf(countries, (page) => {
        const country = page.get("select#country");
        expect(country.value).toBe("BE");
        country.actor.selectOption("BE");
        country.actor.selectOption("FR");
        expect(country.value).toBe("FR");
      }),
    ).toBe("focus:country input:country=FR change:country=FR");
  });

  it("can't choose what isn't there or is disabled", () => {
    const page = createPage(countries);
    const country = page.get("select#country");
    expect(() => country.actor.selectOption("NL")).toThrow(
      new Error('This select has no option "NL" that the actor can choose'),
    );
    expect(() => country.actor.selectOption("XX")).toThrow(/has no option "XX"/);
    country.disabled = true;
    expect(() => country.actor.selectOption("FR")).toThrow(/^This select is disabled/);
  });
});

describe("events", () => {
  it("go to the parents, then to the body, until one stops them", () => {
    const page = createPage(form);
    const log: string[] = [];
    const one = page.get("li#one");
    const list = page.get("ul#list");
    page.body.on({ event: "click", do: () => log.push("body") });
    page.body.on({ event: "click", do: () => log.push("body again") });
    list.on({
      event: "click",
      do: ({ triggeringElement }) => log.push(`list, from ${triggeringElement.id}`),
    });
    one.on({ event: "click", do: () => log.push("one") });
    one.actor.click();
    expect(log).toEqual(["one", "list, from one", "body", "body again"]);
    log.length = 0;
    list.on({ event: "click", do: (event) => event.stop() });
    list.on({ event: "click", do: () => log.push("list again") });
    one.actor.click();
    expect(log).toEqual(["one", "list, from one", "list again"]);
  });

  it("go on when their element is removed on the way", () => {
    const page = createPage(form);
    const onClick = vi.fn();
    page.body.on({ event: "click", do: onClick });
    const one = page.get("li#one");
    one.on({ event: "click", do: () => one.remove() });
    one.actor.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("call the listeners of when they were sent, but for the disposed ones", () => {
    const page = createPage(form);
    const log: string[] = [];
    page.body.on({
      event: "click",
      do: () => {
        log.push("first");
        second.dispose();
        page.body.on({ event: "click", do: () => log.push("late") });
      },
    });
    const second = page.body.on({ event: "click", do: () => log.push("second") });
    page.body.actor.click();
    expect(log).toEqual(["first"]);
  });

  it("give the errors of a listener to the test", () => {
    const page = createPage(form);
    page.body.on({
      event: "click",
      do: () => {
        throw new RangeError("wrong");
      },
    });
    expect(() => page.body.actor.click()).toThrow(new RangeError("wrong"));
  });

  it("send no focus event to what a listener removes or disables", () => {
    const page = createPage(form);
    const log: string[] = [];
    const name = page.get("input#name");
    const save = page.get("button#save");
    recordFocus(log, name, save);
    name.focus();
    name.on({ event: "unfocused", do: () => save.remove() });
    save.focus();
    expect(log).toEqual(["focus:name", "blur:name"]);
    name.focus();
    name.disabled = true;
    page.get("textarea#notes").focus();
    expect(log).toEqual(["focus:name", "blur:name", "focus:name"]);
  });
});

describe("the manual builder", () => {
  it("starts with an empty page", () => {
    const page = createWebPageProvider().asManual().create();
    expect(page.body.content.text).toBe("");
    expect(page.body.getAll("div")).toEqual([]);
  });

  it("gives an actor to every element, wherever it comes from", () => {
    const page = createPage(form);
    const one = page.get("li#one");
    const added = page.create("li");
    page.body.content.add([added]);
    const actors = [
      page.body.actor,
      one.actor,
      one.closest("ul")?.actor,
      page.get("ul#list").getAll("li")[1].actor,
      page.get("li#two").actor,
      added.actor,
    ];
    for (const actor of actors) expect(actor?.click()).toEqual({ isBrowserActionSkipped: false });
    expect(one.actor).not.toHaveProperty("type");
    expect(one.actor).not.toHaveProperty("selectOption");
    expect(page.get("input#name").actor).not.toHaveProperty("selectOption");
  });

  it("creates pages that share nothing", () => {
    const builder = createWebPageProvider().asManual((manual) => manual.withInitialBody(form));
    const [first, second] = [builder.create(), builder.create()];
    first.get("ul#list").remove();
    expect(second.body.getAll("li")).toHaveLength(2);
  });

  it("keeps the options of when it was called, and the last body", () => {
    let kept: IContentBuilder | undefined;
    const builder = createWebPageProvider().asManual((manual) =>
      manual.withInitialBody(form).withInitialBody((body) => {
        kept = body;
        return body.with("p", { id: "only" });
      }),
    );
    kept?.with("p");
    const page = builder.create();
    expect(page.body.getAll("p")).toHaveLength(1);
    expect(page.body.getAll("li")).toEqual([]);
  });

  it("refuses an id used twice, and a list without its value when creating the page", () => {
    expect(() =>
      createWebPageProvider().asManual((manual) =>
        manual.withInitialBody((body) =>
          body.with("p", { id: "a" }).with("ul", (list) => list.with("li", { id: "a" })),
        ),
      ),
    ).toThrow(new TypeError('Two elements have the id "a"'));
    expect(() => createPage((body) => body.with("select", { value: "x" }))).toThrow(
      new TypeError('This select has no option "x"'),
    );
  });

  it("lets the pages of a builder share the functions that listen", () => {
    const log: unknown[] = [];
    const builder = createWebPageProvider().asManual((manual) =>
      manual.withInitialBody((body) =>
        body.with("p", { id: "a" }, (p) =>
          p.on({ event: "click", do: ({ listenedElement }) => log.push(listenedElement) }),
        ),
      ),
    );
    const [first, second] = [builder.create(), builder.create()];
    first.get("p#a").actor.click();
    second.get("p#a").actor.click();
    expect(log[0]).toBe(first.get("p#a"));
    expect(log[1]).toBe(second.get("p#a"));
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
        'A content must be a list of elements and texts, e.g. [{ kind: "li" }, "text"], not undefined',
      ),
    );
  });

  it.each<[string, (body: IContentBuilder) => unknown]>([
    ["A page has only one body", (body) => body.with("body" as "p")],
    ['There is no kind of element "svg"', (body) => body.with("svg" as "p")],
    ['The attributes of an element must be an object, not "a"', (b) => b.with("p", "a" as {})],
    ['The kind "p" has no attribute "value"', (body) => body.with("p", { value: "a" } as {})],
    ['The kind "p" has no attribute "ID"', (body) => body.with("p", { ID: "a" } as {})],
    ['The kind "p" has no attribute "aria-x"', (body) => body.with("p", { "aria-x": 1 } as {})],
    [
      'The kind "p" has no attribute "rel"',
      (b) => b.with("p", (p) => p.withAttribute("rel" as "id", "a")),
    ],
    ["The text must be a string, not 1", (body) => body.with("p", (p) => p.withText(1 as never))],
    [
      "The attribute value must be a string or undefined, not 1",
      (body) => body.with("input", { value: 1 as never }),
    ],
    [
      'The attribute value must be a number or undefined, not "1"',
      (body) => body.with("input[type='number']", { value: "1" as never }),
    ],
    [
      "The attribute title must be a string or undefined, not 1",
      (body) => body.with("p", { title: 1 as never }),
    ],
    [
      "The attribute title must be a string or undefined, not true",
      (body) => body.with("p", (p) => p.withAttribute("title" as "hidden")),
    ],
    [
      "The attribute data-x must be a string, a number or a boolean, not null",
      (body) => body.with("p", { "data-x": null as never }),
    ],
    [
      'Use the kind "radio", not the attribute type',
      (body) => body.with("input", { type: "radio" as "text" }),
    ],
    [
      "Use the kind \"input[type='number']\", not the attribute type",
      (body) => body.with("input", { type: "number" as "text" }),
    ],
    [
      'The type of this input is already "checkbox"',
      (body) => body.with("checkbox", { type: "text" } as {}),
    ],
    [
      'The type of this input is already "number"',
      (body) => body.with("input[type='number']", { type: "text" as "number" }),
    ],
    [
      "What makes the new element must be a function, not null",
      (b) => b.with("ul", {}, null as never),
    ],
    [
      'The kind "br" has no content',
      (body) => body.with("br", (br) => (br as never as typeof body).withText("a")),
    ],
    ['The kind "hr" has no content', (body) => body.with([{ kind: "hr", content: [] as never }])],
    [
      "A content must be an element, a text or undefined, not null",
      (body) => body.with([null as never]),
    ],
    [
      'A content must be a list of elements and texts, e.g. [{ kind: "li" }, "text"], not "a"',
      (body) => body.with([{ kind: "p", content: "a" as never }]),
    ],
    [
      'A declared element has a kind, attributes, content and on, but no "id"',
      (body) => body.with([{ kind: "p", id: "a" } as never]),
    ],
    [
      "An element that exists already can't be in the initial body: describe a new one",
      (body) => body.with("p", (p) => p.with([createPage(form).create("b")])),
    ],
    [
      "do must be a function, not 1",
      (body) => body.with([{ kind: "p", on: [{ event: "click", do: 1 as never }] }]),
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
        .with("input[type='number']", { id: "age", value: 18, min: 1 })
        .with('input[type="date"]', { id: "birth", disabled: true }),
    );
    const age = page.get("input#age[type='number']");
    expect([age.type, age.min, age.value]).toEqual(["number", 1, 18]);
    age.actor.type("0");
    expect(age.value).toBe(180);
    expect(page.get("input#birth[type='date']").disabled).toBe(true);
  });

  it("writes the options as HTML does", () => {
    const page = createPage((body) =>
      body
        .with("input", { id: "a", value: "v", type: "email" })
        .with("button", { id: "b", value: "send", disabled: false, type: "submit" })
        .with("option", { id: "c", value: "w" })
        .with("textarea", { id: "d", value: "x" }),
    );
    const input = page.get("input#a");
    expect([attributeOf(input, "type"), attributeOf(input, "value")]).toEqual(["email", "v"]);
    expect(attributeOf(input, "class")).toBeUndefined();
    const button = page.get("button#b");
    expect([button.disabled, attributeOf(button, "type")]).toEqual([false, "submit"]);
    expect(attributeOf(page.get("option#c"), "value")).toBe("w");
    expect(page.get("textarea#d").value).toBe("x");
    for (const name of ["type", "class", "disabled"]) {
      expect(attributeOf(page.get("textarea#d"), name)).toBeUndefined();
    }
  });

  it("can disable each kind of field, and writes the lines of a text area as the DOM does", () => {
    const kinds = ["button", "checkbox", "input", "option", "radio", "select", "textarea"] as const;
    const page = createPage((body) =>
      body
        .with(kinds.map((kind) => ({ kind, attributes: { id: kind, disabled: true } })))
        .with("textarea", { id: "lines", value: "a\r\nb" }),
    );
    for (const kind of kinds) expect(page.get(kind, { id: kind }).disabled).toBe(true);
    expect(page.get("textarea#lines").value).toBe("a\nb");
  });
});
