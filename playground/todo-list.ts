import type { ElementDeclaration, IWebPageProvider } from "@solidora/web-page";

// Your application code: it receives a page and never knows which mode is behind it.
export function startTodoList(page: IWebPageProvider) {
  const text = page.get("input#text");
  const items = page.get("ul#items");

  function refresh() {
    for (const item of page.getAll("ul#items > li")) {
      item.classes.toggle("done", item.getAll("checkbox")[0]?.checked);
    }
    const left = page.getAll("ul#items > li:not(.done)").length;
    page.get("p#left").content.text = `${left} left to do`;
  }

  const toItem = (name: string): ElementDeclaration => ({
    kind: "li",
    content: [
      { kind: "label", content: [{ kind: "checkbox" }, { kind: "span", content: [name] }] },
      { kind: "button", content: ["Remove"] },
    ],
  });

  function add() {
    if (text.value.trim() === "") return;
    items.content.add([toItem(text.value.trim())]);
    text.value = "";
    refresh();
  }

  page.get("button#add").onClick(add);
  text.onKeyDown("Enter", add);
  text.onKeyDown("Escape", () => {
    text.value = "";
  });
  // Command on a Mac, Control elsewhere. Your editor completes it, and a typo doesn't compile.
  page.onKeyDown("ControlOrMeta+Enter", () => {
    for (const done of page.getAll("ul#items checkbox")) done.checked = true;
    refresh();
  });
  // One listener for all the items, those added later included.
  items.onValueChanged(refresh);
  items.onClick("button", ({ element }) => {
    element.closest("li")?.remove();
    refresh();
  });
  refresh();
}
