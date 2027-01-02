import { describe, test } from "vite-plus/test";
import {
  createWebPageProvider,
  type IContentBuilder,
  type IManualWebPageProvider,
} from "../src/deterministic.ts";

// The manual provider only: with the native one, the browser's own work would dominate. See
// swap.html for the swap of a section in a browser.

/** Operations per benchmark iteration: one takes too little time to measure on its own. */
const BATCH = 100;

const list = (body: IContentBuilder): IContentBuilder =>
  body.with("input", { id: "name" }).with("ul", { id: "list" }, (items) => {
    for (let index = 0; index < BATCH; index++) items.with("li", { id: `item-${index}` });
    return items;
  });

const builder = createWebPageProvider().asManual((manual) => manual.withInitialBody(list));
const create = (): IManualWebPageProvider => builder.create();

describe("a manual page", () => {
  test("creates 100 elements", async ({ bench }) => {
    await bench("creates 100 elements", () => {
      create();
    }).run();
  });

  const page = create();
  const last = page.get("li", { id: `item-${BATCH - 1}` });
  let clicks = 0;
  page.body.on({ event: "click", do: () => clicks++ });
  page.body.on({ event: "keyDown", key: "Control+S", do: () => clicks++ });

  test("finds the last of 100 elements, 100 times", async ({ bench }) => {
    await bench("finds the last of 100 elements, 100 times", () => {
      for (let index = 0; index < BATCH; index++) page.get("li", { id: last.id });
    }).run();
  });

  test("lists 100 elements with a selector", async ({ bench }) => {
    await bench("lists 100 elements with a selector", () => {
      page.body.getAll("body > ul#list li");
    }).run();
  });

  test("clicks 100 times", async ({ bench }) => {
    await bench("clicks 100 times", () => {
      for (let index = 0; index < BATCH; index++) last.actor.perform({ action: "click" });
    }).run();
  });

  test("presses a shortcut 100 times", async ({ bench }) => {
    await bench("presses a shortcut 100 times", () => {
      for (let index = 0; index < BATCH; index++)
        page.actor.perform({ action: "press", with: "Control+S" });
    }).run();
  });

  test("swaps a list of 100 elements", async ({ bench }) => {
    const other = create();
    await bench("swaps a list of 100 elements", async () => {
      const prepared = await other.get("ul#list").prepareSwap((next) => {
        for (let index = 0; index < BATCH; index++) {
          const item = other.create("li");
          item.id = `item-${index}`;
          next.content.add([item]);
        }
      });
      prepared.swap();
    }).run();
  });

  test("types 100 characters", async ({ bench }) => {
    const name = page.get("input#name");
    const text = "a".repeat(BATCH);
    await bench("types 100 characters", () => {
      name.value = "";
      name.actor.perform({ action: "type", with: text });
    }).run();
  });
});
