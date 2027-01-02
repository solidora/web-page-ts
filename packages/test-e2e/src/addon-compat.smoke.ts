// The compat addon, from both entries: the native one needs a browser, the other works everywhere.
import { createWebPageProvider } from "@solidora/web-page";
import { createWebPageProvider as createDeterministic } from "@solidora/web-page/deterministic";
import { addon } from "@solidora/web-page-addon-compat";
import { addon as deterministicAddon } from "@solidora/web-page-addon-compat/deterministic";
import { check, checkThrows, scenario } from "./scenario.ts";

const page = createDeterministic()
  .use(deterministicAddon())
  .asManual((manual) =>
    manual.withInitialBody((body) =>
      body.with("input", { id: "name", value: "Ada" }).with("ul", { id: "tasks" }),
    ),
  )
  .create();

export const done: Promise<void> = scenario({
  "the document in memory finds and adds elements": () => {
    const { document } = page.compat;
    const name = document.querySelector<HTMLInputElement>("body > #name");
    const task = document.createElement("li");
    task.textContent = name?.value ?? "";
    task.className = "task";
    task.style.maxWidth = "10px";
    task.dataset.taskId = "1";
    document.getElementById("tasks")?.appendChild(task);
    check(document.querySelectorAll(".task:first-child")[0] === task, "found");
    check(page.body.getAll("ul#tasks > li.task")[0].content.text === "Ada", "on the same page");
    check(task.getAttribute("style") === "max-width: 10px;", "a style");
    check(document.querySelector("[data-task-id='1']") === task, "a data attribute");
  },
  "its listeners get the events of the actor": () => {
    const [task] = page.body.getAll("li");
    let clicks = 0;
    const listen = (event: Event): void => {
      clicks++;
      event.preventDefault();
    };
    page.compat.document.addEventListener("click", listen, { once: true });
    check(task.actor.perform({ action: "click" }).isBrowserActionSkipped, "skipped");
    task.actor.perform({ action: "click" });
    check(clicks === 1, "only once");
  },
  "what it doesn't have says so": () => {
    const { document } = page.compat;
    checkThrows(() => document.body.scrollWidth, Error, "a size");
    checkThrows(() => document.body.append(document.body), DOMException, "in itself");
  },
  "a native page gives the elements of the browser": () => {
    const create = (): Document =>
      createWebPageProvider().use(addon()).asNative().create().compat.document;
    if (!("document" in globalThis)) return checkThrows(create, TypeError, "no page");
    const document = create();
    check(document.body === globalThis.document.body, "the same body");
    check(document.createElement("p") instanceof HTMLParagraphElement, "its classes");
    checkThrows(() => document.title, Error, "a title");
  },
});
