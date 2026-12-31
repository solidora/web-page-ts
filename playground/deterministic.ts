// Manual mode, for tests: the page is in memory, and this script is the actor.
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { startLongList } from "./long-list.ts";
import { startTodoList } from "./todo-list.ts";

const page = createWebPageProvider()
  .asManual((manual) =>
    manual
      .withInitialBody((body) =>
        body
          .with("input", { id: "text" })
          .with("button", { id: "add" })
          .with("ul", { id: "items" })
          .with("p", { id: "left" }),
      )
      // The keyboard of a Mac, whatever computer runs this: "ControlOrMeta" is Command.
      .withKeyboard("mac"),
  )
  .create();
startTodoList(page);

function show(action: string) {
  const items = page
    .getAll("ul#items > li")
    .map(
      (item) => `[${item.classes.has("done") ? "x" : " "}] ${item.getAll("span")[0]?.content.text}`,
    );
  console.log(action.padEnd(24), page.get("p#left").content.text, items);
}

const text = page.get("input#text");
text.actor.type("Buy bread");
page.get("button#add").actor.click();
show("click on Add");

text.actor.type("Call Ada\n");
show("type, with Enter");

text.actor.type("Never mind");
page.actor.press("Escape");
show(`Escape, text is "${text.value}"`);

page.getAll("ul#items checkbox")[0]?.actor.click();
show("click on a checkbox");

page.actor.press("Meta+Enter");
show("Command+Enter");

page.getAll("ul#items button")[0]?.actor.click();
show("click on Remove");

// The swap: nothing is drawn here, so the test chooses the duration.
const listPage = createWebPageProvider()
  .asManual((manual) =>
    manual.withInitialBody((body) =>
      body
        .with("button", { id: "draw", disabled: true })
        .with("button", { id: "swap", disabled: true })
        .with("p", { id: "watermark" })
        .with("section", { id: "list" }),
    ),
  )
  .create();
await startLongList(listPage, async (change) => {
  change();
  return 5;
});

listPage.get("input#note").actor.type("kept");
listPage.get("button#swap").actor.click();
await new Promise((resolve) => setTimeout(resolve));
console.log(
  listPage.get("p#watermark").content.text,
  listPage.getAll("section#list li")[0]?.content.text,
  listPage.get("input#note").value,
);
