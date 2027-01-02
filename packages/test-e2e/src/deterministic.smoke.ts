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
    name.on({ event: "valueChanging", do: ({ value }) => values.push(value) });
    const typed = name.actor.perform([{ action: "type", with: "hé🎉" }, { action: "click" }]);
    check(!typed[1].isBrowserActionSkipped, "not skipped");
    check(values.join() === "h,hé,hé🎉", `values: got ${values.join()}`);
  },
  "the actor clicks and chooses": () => {
    const box = page.get("checkbox", { id: "done" });
    box.actor.perform({ action: "click" });
    check(box.checked, "checkbox");
    const country = page.get("select", { id: "country" });
    country.actor.perform({ action: "selectOption", with: "BE" });
    check(country.value === "BE", "country");
  },
  "the actor presses a shortcut until it is disposed of": () => {
    let count = 0;
    const listener = page.body.on({
      event: "keyDown",
      key: "ControlOrMeta+S",
      do: (event) => {
        count++;
        event.skipBrowserAction();
      },
    });
    check(
      page.actor.perform({ action: "press", with: "Meta+S" }).isBrowserActionSkipped,
      "prevented",
    );
    page.actor.perform({ action: "press", with: "Control+S" });
    listener[Symbol.dispose]();
    page.actor.perform({ action: "press", with: "Meta+S" });
    check(count === 1, `calls: got ${count}`);
  },
  "elements are added and removed": () => {
    const tasks = page.get("ul", { id: "tasks" });
    tasks.content.add("li", { "data-task": 2 }, (task) => task.withText("Call Ada"));
    tasks.on({
      event: "click",
      where: "li",
      do: ({ listenedElement }) => listenedElement.remove(),
    });
    tasks.getAll("li")[0]?.actor.perform({ action: "click" });
    check(tasks.content.text === "Call Ada", `tasks: got ${tasks.content.text}`);
    checkThrows(() => page.get("ul", { id: "name" }), Error, "wrong kind");
    check(page.get("ul#tasks") === tasks, "same element, by selector");
    check(page.body.getAll('table, ul[id="tasks"]')[0] === tasks, "elements of two selectors");
    checkThrows(() => page.body.getAll("form + li" as "li"), TypeError, "wrong selector");
  },
  "the actor resizes, hides and leaves the page": () => {
    const log: unknown[] = [];
    const listeners = [
      page.body.on({ event: "sizeChanged", do: ({ size }) => log.push(size.width) }),
      page.body.on({ event: "visibilityChanged", do: ({ visible }) => log.push(visible) }),
      page.on({ event: "leaving", do: ({ askToConfirm }) => askToConfirm() }),
    ];
    page.actor.perform({ action: "resize", with: { width: 400, height: 800 } });
    page.actor.perform({ action: "hide" });
    check(page.actor.perform({ action: "leave" }).isConfirmationAsked, "asks to confirm");
    for (const listener of listeners) listener.dispose();
    page.actor.perform({ action: "show" });
    check(log.join() === "400,false", `events: got ${log.join()}`);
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
