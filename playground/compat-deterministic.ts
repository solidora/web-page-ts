// Manual mode, with the compat addon: the todo list written for the DOM, on a page in memory.
import { createWebPageProvider } from "@solidora/web-page/deterministic";
import { addon } from "@solidora/web-page-addon-compat/deterministic";
import { startCompatTodoList } from "./compat-todo-list.ts";

const page = createWebPageProvider()
  .use(addon())
  .asManual((manual) =>
    manual.withInitialBody((body) =>
      body
        .with("input", { id: "text" })
        .with("button", { id: "add" })
        .with("ul", { id: "items" })
        .with("p", { id: "left" }),
    ),
  )
  .create();
startCompatTodoList(page);

// Both APIs are on the same page: here, the DOM's names read what the actor did.
const { document } = page.compat;

function show(action: string) {
  const items = Array.from(
    document.querySelectorAll("#items > li"),
    (item) => `[${item.matches(".done") ? "x" : " "}] ${item.querySelector("span")?.textContent}`,
  );
  console.log(action.padEnd(24), document.getElementById("left")?.textContent, items);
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

page.actor.press("Control+Enter");
show("Control+Enter");

page.getAll("ul#items button")[0]?.actor.click();
show("click on Remove");

// What the addon doesn't have yet says so, instead of giving `undefined`.
try {
  console.log(document.title);
} catch (error) {
  console.log((error as Error).message);
}
