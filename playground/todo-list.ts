import type { IWebPageProvider } from "@solidora/web-page";

// Your application code: it receives a page and never knows which mode is behind it.
export function startTodoList(page: IWebPageProvider) {
  const text = page.getElement("input#text");
  const items = page.getElement("ul#items");

  function refresh() {
    for (const item of page.getElements("ul#items > li")) {
      const [done] = item.getElements("checkbox");
      if (done?.checked) item.classList.add("done");
      else item.classList.remove("done");
    }
    const left = page.getElements("ul#items > li:not(.done)").length;
    page.getElement("p#left").textContent = `${left} left to do`;
  }

  function add() {
    if (text.value.trim() === "") return;
    const name = page.createElement("span");
    name.textContent = text.value.trim();
    const label = page.createElement("label");
    label.append(page.createElement("checkbox"), name);
    const remove = page.createElement("button");
    remove.textContent = "Remove";
    const item = page.createElement("li");
    item.append(label, remove);
    items.append(item);
    text.value = "";
    refresh();
  }

  page.getElement("button#add").onClick(add);
  text.onKeyDown("Enter", add);
  text.onKeyDown("Escape", () => {
    text.value = "";
  });
  // Command on a Mac, Control elsewhere. Your editor completes it, and a typo doesn't compile.
  page.onKeyDown("ControlOrMeta+Enter", () => {
    for (const done of page.getElements("ul#items checkbox")) done.checked = true;
    refresh();
  });
  // One listener for all the items, those added later included.
  items.onChange(refresh);
  items.onClick((event) => {
    if (event.target.kind !== "button") return;
    event.target.closest("li")?.remove();
    refresh();
  });
  refresh();
}
