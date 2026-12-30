// The manual provider, from the package's deterministic entry: it works on every runtime.
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { check, checkThrows, scenario } from "./scenario.ts";

const page = createWebPageProvider()
  .asManual((manual) =>
    manual
      .withInitialBody((body) =>
        body
          .with("input", { id: "name" })
          .with("checkbox", { id: "done" })
          .with("select", { id: "country" }, (country) =>
            country
              .with("option", { value: "FR" }, (option) => option.withText("France"))
              .with("option", { value: "BE" }, (option) => option.withText("Belgium")),
          )
          .with("ul", { id: "tasks" }, (tasks) =>
            tasks.with([{ kind: "li", content: ["Buy bread"] }]),
          ),
      )
      .withKeyboard("mac"),
  )
  .create();

export const done: Promise<void> = scenario({
  "the actor types": () => {
    const name = page.get("input", { id: "name" });
    const values: string[] = [];
    name.onValueChanging(({ value }) => values.push(value));
    name.actor.type("hé🎉");
    check(values.join() === "h,hé,hé🎉", `values: got ${values.join()}`);
  },
  "the actor clicks and chooses": () => {
    const box = page.get("checkbox", { id: "done" });
    box.actor.click();
    check(box.checked, "checkbox");
    const country = page.get("select", { id: "country" });
    country.actor.selectOption("BE");
    check(country.value === "BE", "country");
  },
  "the actor presses a shortcut until it is disposed of": () => {
    let count = 0;
    const listener = page.onKeyDown("ControlOrMeta+S", (event) => {
      count++;
      event.skipBrowserAction();
    });
    check(page.actor.press("Meta+S").isBrowserActionSkipped, "prevented");
    page.actor.press("Control+S");
    listener[Symbol.dispose]();
    page.actor.press("Meta+S");
    check(count === 1, `calls: got ${count}`);
  },
  "elements are added and removed": () => {
    const tasks = page.get("ul", { id: "tasks" });
    tasks.content.add("li", { "data-task": 2 }, (task) => task.withText("Call Ada"));
    tasks.onClick("li", ({ element }) => element.remove());
    tasks.getAll("li")[0]?.actor.click();
    check(tasks.content.text === "Call Ada", `tasks: got ${tasks.content.text}`);
    checkThrows(() => page.get("ul", { id: "name" }), Error, "wrong kind");
    check(page.get("ul#tasks") === tasks, "same element, by selector");
    check(page.getAll('table, ul[id="tasks"]')[0] === tasks, "elements of two selectors");
    checkThrows(() => page.getAll("form + li" as "li"), TypeError, "wrong selector");
  },
  "a new version replaces a section": async () => {
    const tasks = page.get("ul#tasks");
    const prepared = await tasks.prepareSwap((next) => {
      next.content.add("li");
    });
    check(page.get("ul#tasks") === tasks, "the old version, until the swap");
    const shown = prepared.swap();
    check(page.get("ul#tasks") === shown, "the new version");
    checkThrows(() => prepared.swap(), Error, "swapped twice");
  },
});
