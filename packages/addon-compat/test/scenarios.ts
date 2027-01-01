import type { InitialBody } from "@solidora/web-page";

/** What the user does, in each mode. */
interface IUser {
  click(id: string): void;
  press(key: string): void;
}

/** What each scenario starts with. */
export const BODY: InitialBody = (body) =>
  body
    .with("h1", { id: "title", class: "big  blue", lang: "en" }, (it) => it.withText("Tasks"))
    .with("ul", { id: "tasks", "data-list-id": "7" }, (list) =>
      list
        .with("li", { id: "one", class: "task done" }, (it) => it.withText("Buy bread"))
        .with("li", { id: "two", class: "task", title: "a, b" }, (it) =>
          it.withText("Call ").with("b", { id: "who" }, (b) => b.withText("Ada")),
        )
        .with("li", { id: "1.3", class: "task-3" }),
    )
    .with("form", { id: "form" }, (form) =>
      form
        .with("input", { id: "name", value: "Ada", required: true })
        .with("checkbox", { id: "done", checked: true })
        .with("checkbox", { id: "late" })
        .with("select", { id: "country", value: "BE" }, (it) =>
          it.with("option", { value: "FR" }).with("option", { value: "BE" }),
        )
        .with("textarea", { id: "notes" }, (it) => it.withText("Hi"))
        .with("button", { id: "save", type: "submit" })
        .with("label", { id: "label", for: "name" })
        .with("a", { id: "link", href: "https://example.org", rel: "help" }),
    );

type Scenario = (document: Document, user: IUser) => unknown;

const idsOf = (all: Iterable<Element>): readonly string[] => Array.from(all, ({ id }) => id);

/** What an action throws, or gives. */
function outcomeOf(act: () => unknown): unknown {
  try {
    return act();
  } catch (error) {
    return `throws ${(error as Error).name}`;
  }
}

const by = <T extends HTMLElement = HTMLElement>(document: Document, id: string): T =>
  document.getElementById(id) as T;

const SELECTORS = [
  "li",
  "LI",
  "#tasks",
  "ul#tasks > li.done",
  "#tasks *",
  "#tasks li b",
  "body b",
  ".task",
  ".task.done",
  ".task:not(.done)",
  "li:not(.done, .task-3)",
  "li, b,#save",
  "li + li",
  "li ~ li",
  "li+li>b",
  "h1 ~ form",
  "[data-list-id]",
  "[data-list-id='7']",
  '[title="a, b"]',
  "[TITLE]",
  "[class~=task]",
  '[class~=""]',
  "[class|=task]",
  "[lang|='en']",
  "[class^='task']",
  "[class$=done]",
  "[class*='sk-']",
  '[class*=""]',
  '[class^=""]',
  '[class$=""]',
  "[ id = 'one' ]",
  "#\\31 \\.3",
  "li[title='a, b']",
  "li:first-child",
  "li:last-child",
  "body > :first-child",
  "input:checked",
  ":not(option):checked",
  "[href^=https]",
  " li.done ",
  "ul >li",
  "#none",
  "[title='\\61, b']",
  "input[required][value=Ada]",
];

const wordsOf = (text: string): readonly string[] => text.split(" ");

const COMMON_PROPERTIES = wordsOf(
  "id className title lang dir hidden tagName nodeName localName namespaceURI nodeType textContent childElementCount isConnected",
);

/** The ones that only some elements have. */
const OWN_PROPERTIES = {
  title: "",
  one: "",
  name: "name disabled required readOnly placeholder multiple value checked defaultChecked defaultValue max min step type alt src",
  done: "checked defaultChecked value type",
  late: "checked defaultChecked value defaultValue",
  country: "name disabled required multiple value type",
  notes: "name disabled required readOnly placeholder value type",
  save: "name disabled value type",
  label: "htmlFor",
  link: "href rel target download",
} as const;

/** Each one does the same thing with the DOM and with the page in memory. */
export const SCENARIOS: Readonly<Record<string, Scenario>> = {
  ...Object.fromEntries(
    SELECTORS.map((selector): [string, Scenario] => [
      `finds ${selector}`,
      (document) => [
        idsOf(document.querySelectorAll(selector)),
        document.querySelector(selector)?.id,
        idsOf(by(document, "tasks").querySelectorAll(selector)),
        by(document, "one").matches(selector),
        by(document, "who").closest(selector)?.id,
      ],
    ]),
  ),
  "finds from :scope": (document) => [
    idsOf(by(document, "tasks").querySelectorAll(":scope > li")),
    idsOf(by(document, "tasks").querySelectorAll(":scope b")),
    by(document, "tasks").matches(":scope"),
    by(document, "who").closest(":scope")?.id,
  ],
  "reads the properties": (document) =>
    Object.entries(OWN_PROPERTIES).map(([id, own]) =>
      [...COMMON_PROPERTIES, ...wordsOf(own)].map((name) => [name, by(document, id)[name as "id"]]),
    ),
  "writes the properties": (document) => {
    const input = by<HTMLInputElement>(document, "name");
    input.className = "field";
    input.title = "Your name";
    input.dir = "LTR";
    input.hidden = true;
    input.disabled = true;
    input.required = false;
    input.type = "EMAIL";
    input.name = "who";
    input.value = "Bob";
    const seen = [input.dir, input.type, input.value, input.defaultValue, input.required];
    input.type = "nothing";
    input.dir = "up";
    const names = ["class", "title", "dir", "hidden", "disabled", "required", "type", "name"];
    const box = by<HTMLInputElement>(document, "late");
    box.checked = true;
    const link = by<HTMLAnchorElement>(document, "link");
    link.href = "https://example.org/a b";
    return [
      seen,
      input.type,
      input.dir,
      names.map((name) => input.getAttribute(name)),
      box.checked,
      box.hasAttribute("checked"),
      link.href,
      link.getAttribute("href"),
    ];
  },
  "reads the values": (document) => {
    const list = by<HTMLSelectElement>(document, "country");
    const before = list.value;
    list.value = "FR";
    const after = list.value;
    list.value = "nowhere";
    const notes = by<HTMLTextAreaElement>(document, "notes");
    const text = notes.value;
    notes.value = "a\r\nb";
    const input = by<HTMLInputElement>(document, "name");
    input.value = null as unknown as string;
    return [before, after, list.value, text, notes.value, notes.textContent, input.value];
  },
  "reads and writes attributes": (document) => {
    const title = by(document, "title");
    title.setAttribute("DATA-X", 1 as unknown as string);
    title.setAttribute("aria-label", "All");
    return [
      title.getAttribute("data-x"),
      title.getAttribute("none"),
      title.hasAttribute("Aria-Label"),
      title.getAttributeNames(),
      title.toggleAttribute("hidden"),
      title.hidden,
      title.toggleAttribute("hidden"),
      title.toggleAttribute("hidden", false),
      title.toggleAttribute("inert", true),
      title.toggleAttribute("inert", true),
      title.getAttribute("inert"),
      title.removeAttribute("lang"),
      title.lang,
    ];
  },
  "changes the classes": (document) => {
    const { classList } = by(document, "title");
    const read = (): unknown => [
      classList.value,
      classList.length,
      Array.from(classList),
      String(classList),
    ];
    const first = read();
    classList.add("a", "b", "a");
    classList.remove("blue", "none");
    const log: unknown[] = [first, read(), classList.contains("a"), classList.contains("blue")];
    log.push(classList.toggle("a"), classList.toggle("a"), classList.toggle("a", true));
    log.push(classList.toggle("a", false), classList.toggle("a", false), read());
    log.push(classList.replace("b", "c"), classList.replace("b", "d"), read());
    log.push(classList.replace("c", "big"), read(), classList.item(0), classList.item(9));
    log.push(
      outcomeOf(() => classList.add("")),
      outcomeOf(() => classList.remove("a b")),
    );
    log.push(
      outcomeOf(() => classList.toggle("a b")),
      outcomeOf(() => classList.replace("", "x")),
    );
    classList.forEach((name, index, all) => log.push([name, index, all === classList]));
    classList.value = "x  y";
    log.push(by(document, "title").className);
    Object.assign(by(document, "title"), { classList: "z" });
    log.push(classList.value);
    const plain = by(document, "tasks");
    plain.classList.remove("a");
    log.push(plain.hasAttribute("class"), plain.classList.length);
    plain.classList.add("a");
    plain.classList.remove("a");
    log.push(plain.getAttribute("class"));
    return log;
  },
  "changes the styles": (document) => {
    const title = by(document, "title");
    const { style } = title;
    const isSame = title.style === style;
    style.maxWidth = "10px";
    style.setProperty("--accent", "teal");
    style.setProperty("color", "red", "important");
    style.cssFloat = "left";
    const log: unknown[] = [title.getAttribute("style"), style.maxWidth, style.color, style.top];
    log.push(style.getPropertyValue("--accent"), style.getPropertyValue("float"), style.cssText);
    log.push(style.removeProperty("max-width"), style.removeProperty("top"));
    style.color = "";
    style.setProperty("float", null);
    log.push(style.cssText);
    style.cssText = "LEFT: 1px";
    log.push(style.cssText, style.left);
    Object.assign(title, { style: "top: 2px" });
    log.push(style.top, style.left);
    return [isSame, ...log];
  },
  "changes the dataset": (document) => {
    const { dataset } = by(document, "tasks");
    dataset.userName = "Ada";
    dataset.count = 3 as unknown as string;
    const log: unknown[] = [
      dataset.listId,
      dataset.none,
      Object.entries(dataset),
      "count" in dataset,
    ];
    delete dataset.listId;
    log.push(Object.keys(dataset), by(document, "tasks").getAttributeNames(), "none" in dataset);
    log.push(Object.hasOwn(dataset, "none"), Object.hasOwn(dataset, "count"));
    return log;
  },
  "goes around": (document) => {
    const two = by(document, "two");
    const lone = document.createElement("P");
    return [
      two.parentElement?.id,
      two.parentNode === by(document, "tasks"),
      two.previousElementSibling?.id,
      two.nextElementSibling?.id,
      by(document, "one").previousElementSibling,
      by(document, "1.3").nextElementSibling,
      by(document, "tasks").firstElementChild?.id,
      by(document, "tasks").lastElementChild?.id,
      two.firstElementChild?.firstElementChild,
      two.lastElementChild?.lastElementChild,
      two.ownerDocument.nodeType,
      [lone.localName, lone.parentElement, lone.nextElementSibling, lone.isConnected],
      by(document, "tasks").contains(by(document, "who")),
      two.contains(two),
      two.contains(by(document, "one")),
      two.contains(null),
      document.body.firstElementChild === by(document, "title"),
      document.nodeType,
      document.getElementById("none"),
    ];
  },
  "has lists that follow the page": (document) => {
    const list = by(document, "tasks");
    const { children } = list;
    const live = [
      children,
      list.getElementsByTagName("LI"),
      document.getElementsByClassName("task"),
      document.getElementsByClassName(" done task "),
      document.getElementsByClassName(""),
    ];
    const fixed = document.querySelectorAll("li");
    const added = document.createElement("li");
    added.className = "task done";
    list.append(added);
    const seen: unknown[] = [...live, fixed].map((all) => [all.length, idsOf(all)]);
    fixed.forEach((item, index, all) => seen.push([item.id, index, all === fixed]));
    const each = function (this: unknown): void {
      seen.push(this);
    };
    fixed.forEach(each, "self");
    seen.push(Array.from(fixed.entries(), ([index, { id }]) => [index, id]));
    seen.push(Array.from(fixed.keys()), idsOf(fixed.values()));
    seen.push(children[1].id, children[9], children.item(0)?.id, children.item(9), 1 in children);
    seen.push(9 in children, fixed[0] === children[0], "length" in fixed);
    return seen;
  },
  "adds and moves": (document) => {
    const list = by(document, "tasks");
    const item = (id: string): HTMLElement => Object.assign(document.createElement("li"), { id });
    const [one, two, three] = [by(document, "one"), by(document, "two"), by(document, "1.3")];
    const log: unknown[] = [];
    const note = (result?: unknown): number => log.push([idsOf(list.children), result]);
    list.append(item("a"), one);
    note();
    list.prepend("text", item("b"), three);
    note(list.textContent);
    two.before(item("c"), "x");
    two.after(item("d"));
    note(list.textContent);
    one.replaceWith(item("e"), "y");
    note(one.isConnected);
    two.replaceWith(item("f"), two);
    note(two.isConnected);
    note(list.appendChild(one) === one);
    note(list.insertBefore(three, one) === three);
    note(list.insertBefore(three, three) === three);
    note(list.insertBefore(item("g"), null).id);
    note(list.removeChild(two) === two);
    note(list.replaceChild(two, one) === one);
    note(list.replaceChild(two, two) === two);
    note(outcomeOf(() => list.removeChild(one)));
    note(outcomeOf(() => list.insertBefore(one, by(document, "title"))));
    note(outcomeOf(() => list.replaceChild(one, one)));
    note(outcomeOf(() => list.append(list)));
    note(outcomeOf(() => two.append(document.body)));
    note(outcomeOf(() => two.before(list)));
    one.before("nothing");
    one.after("nothing");
    one.replaceWith(item("h"));
    one.remove();
    note();
    list.replaceChildren(one, "z");
    note(list.textContent);
    list.textContent = "only";
    note(list.textContent);
    list.textContent = null;
    note(list.textContent);
    return log;
  },
  "copies an element without its content": (document) => {
    const copy = by(document, "two").cloneNode() as HTMLElement;
    return [copy.id, copy.title, copy.textContent, copy.isConnected];
  },
  "moves the focus": (document) => {
    const log: unknown[] = [];
    const name = by(document, "name");
    const active = (): number =>
      log.push(document.activeElement?.id, document.activeElement === name);
    for (const type of ["focus", "blur"]) {
      name.addEventListener(type, ({ target }) => log.push([type, (target as Element).id]));
      document.addEventListener(type, () => log.push(`down ${type}`), true);
      document.addEventListener(type, () => log.push("never"));
    }
    log.push(document.activeElement === document.body);
    name.focus();
    active();
    by(document, "title").focus();
    active();
    name.blur();
    active();
    return log;
  },
  "listens to clicks": (document, user) => {
    const log: unknown[] = [];
    const [one, list] = [by(document, "one"), by(document, "tasks")];
    let first: Event | undefined;
    one.addEventListener("click", function (this: unknown, event) {
      first = event;
      log.push([event.type, event.target === one, event.currentTarget === one, this === one]);
      log.push(event.defaultPrevented);
      event.preventDefault();
    });
    list.addEventListener("click", {
      handleEvent: (event) =>
        void log.push(event === first, event.currentTarget === list, event.defaultPrevented),
    });
    document.addEventListener("click", ({ target, currentTarget }) => {
      log.push([(target as Element).id, (currentTarget as Document).nodeType]);
    });
    list.addEventListener("click", null as never);
    user.click("one");
    log.push(first?.currentTarget);
    return log;
  },
  "stops, repeats and forgets listeners": (document, user) => {
    const log: string[] = [];
    const one = by(document, "one");
    const twice = (): number => log.push("twice");
    const gone = (): number => log.push("gone");
    const once = (): number => log.push("once");
    const stop = new AbortController();
    one.addEventListener("click", once, { once: true });
    one.addEventListener("click", twice);
    one.addEventListener("click", twice, false);
    one.addEventListener("click", twice, { passive: true });
    one.addEventListener("click", gone);
    one.addEventListener("click", () => log.push("signal"), { signal: stop.signal });
    one.addEventListener("click", () => log.push("never"), { signal: AbortSignal.abort() });
    user.click("one");
    one.removeEventListener("click", gone, true);
    one.removeEventListener("click", gone);
    one.removeEventListener("click", gone);
    stop.abort();
    user.click("one");
    one.addEventListener("click", (event) => event.stopPropagation());
    document.addEventListener("click", () => log.push("page"));
    user.click("one");
    user.click("two");
    document.removeEventListener("click", twice);
    return log;
  },
  "listens to keys": (document, user) => {
    const log: unknown[] = [];
    document.addEventListener("keydown", (event) =>
      log.push([
        event.key,
        event.repeat,
        event.ctrlKey,
        event.shiftKey,
        event.altKey,
        event.metaKey,
      ]),
    );
    user.press("Enter");
    return log;
  },
};
