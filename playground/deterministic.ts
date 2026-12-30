// Manual mode, for tests: the page is in memory, and this script is the user.
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { startLongList } from "./long-list.ts";
import { startTodoList } from "./todo-list.ts";

const page = createWebPageProvider()
  .asManual((manual) =>
    manual
      .withInitialBody((body) =>
        body
          .withElement("input", { id: "text" })
          .withElement("button", { id: "add" })
          .withElement("ul", { id: "items" })
          .withElement("p", { id: "left" }),
      )
      // The keyboard of a Mac, whatever computer runs this: "ControlOrMeta" is Command.
      .withKeyboard("mac"),
  )
  .create();
startTodoList(page);

function show(action: string) {
  const items = page
    .getElements("ul#items > li")
    .map(
      (item) =>
        `[${item.classList.contains("done") ? "x" : " "}] ${item.getElements("span")[0]?.textContent}`,
    );
  console.log(action.padEnd(24), page.getElement("p#left").textContent, items);
}

const text = page.getElement("input#text");
text.user.type("Buy bread");
page.getElement("button#add").user.click();
show("click on Add");

text.user.type("Call Ada\n");
show("type, with Enter");

text.user.type("Never mind");
page.user.press("Escape");
show(`Escape, text is "${text.value}"`);

page.getElements("ul#items checkbox")[0]?.user.click();
show("click on a checkbox");

page.user.press("Meta+Enter");
show("Command+Enter");

page.getElements("ul#items button")[0]?.user.click();
show("click on Remove");

// The swap: nothing is drawn here, so the test chooses the duration.
const listPage = createWebPageProvider()
  .asManual((manual) =>
    manual.withInitialBody((body) =>
      body
        .withElement("button", { id: "draw", disabled: true })
        .withElement("button", { id: "swap", disabled: true })
        .withElement("p", { id: "watermark" })
        .withElement("section", { id: "list" }),
    ),
  )
  .create();
await startLongList(listPage, async (change) => {
  change();
  return 5;
});

listPage.getElement("input#note").user.type("kept");
listPage.getElement("button#swap").user.click();
await new Promise((resolve) => setTimeout(resolve));
console.log(
  listPage.getElement("p#watermark").textContent,
  listPage.getElements("section#list li")[0]?.textContent,
  listPage.getElement("input#note").value,
);
