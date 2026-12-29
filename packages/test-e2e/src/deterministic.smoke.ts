// The manual provider, from the package's deterministic entry: it works on every runtime.
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { check, checkThrows, scenario } from "./scenario.ts";

const page = createWebPageProvider()
  .asManual((manual) =>
    manual
      .withInitialBody((body) =>
        body
          .withElement("input", { id: "name" })
          .withElement("checkbox", { id: "done" })
          .withElement("select", { id: "country" }, (country) =>
            country
              .withElement("option", { value: "FR", textContent: "France" })
              .withElement("option", { value: "BE", textContent: "Belgium" }),
          )
          .withElement("ul", { id: "tasks" }, (tasks) =>
            tasks.withElement("li", { textContent: "Buy bread" }),
          ),
      )
      .withKeyboard("mac"),
  )
  .create();

export const done: Promise<void> = scenario({
  "the user types": () => {
    const name = page.getElement("input", { id: "name" });
    const values: string[] = [];
    name.onInput(() => values.push(name.value));
    name.user.type("hé🎉");
    check(values.join() === "h,hé,hé🎉", `values: got ${values.join()}`);
  },
  "the user clicks and chooses": () => {
    const box = page.getElement("checkbox", { id: "done" });
    box.user.click();
    check(box.checked, "checkbox");
    const country = page.getElement("select", { id: "country" });
    country.user.selectOption("BE");
    check(country.value === "BE", "country");
  },
  "the user presses a shortcut until it is disposed of": () => {
    let count = 0;
    const listener = page.onKeyDown("ControlOrMeta+S", (event) => {
      count++;
      event.preventDefault();
    });
    check(page.user.press("Meta+S").defaultPrevented, "prevented");
    page.user.press("Control+S");
    listener[Symbol.dispose]();
    page.user.press("Meta+S");
    check(count === 1, `calls: got ${count}`);
  },
  "elements are added and removed": () => {
    const tasks = page.getElement("ul", { id: "tasks" });
    const task = page.createElement("li");
    task.textContent = "Call Ada";
    tasks.append(task);
    tasks.onClick(({ target }) => target.closest("li")?.remove());
    tasks.getElements("li")[0]?.user.click();
    check(tasks.textContent === "Call Ada", `tasks: got ${tasks.textContent}`);
    checkThrows(() => page.getElement("ul", { id: "name" }), Error, "wrong kind");
    check(page.getElement("ul#tasks") === tasks, "same element, by selector");
    check(page.getElements('table, ul[id="tasks"]')[0] === tasks, "elements of two selectors");
    checkThrows(() => page.getElements("form + li" as "li"), TypeError, "wrong selector");
  },
  "a new version replaces a section": async () => {
    const tasks = page.getElement("ul#tasks");
    const prepared = await tasks.prepareSwap((next) => {
      next.append(page.createElement("li"));
    });
    check(page.getElement("ul#tasks") === tasks, "the old version, until the swap");
    const shown = prepared.swap();
    check(page.getElement("ul#tasks") === shown, "the new version");
    checkThrows(() => prepared.swap(), Error, "swapped twice");
  },
});
