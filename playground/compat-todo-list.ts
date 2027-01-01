import type { IWebPageProvider } from "@solidora/web-page";
import type { WithCompatApi } from "@solidora/web-page-addon-compat";

// The same todo list, written for the DOM: only the first line says where `document` comes from.
export function startCompatTodoList({ compat: { document } }: IWebPageProvider & WithCompatApi) {
  const text = document.querySelector<HTMLInputElement>("#text")!;
  const items = document.getElementById("items")!;
  const left = document.getElementById("left")!;

  function refresh() {
    for (const item of items.querySelectorAll("li")) {
      item.classList.toggle("done", item.querySelector("input:checked") !== null);
    }
    const count = items.querySelectorAll("li:not(.done)").length;
    left.textContent = `${count} left to do`;
  }

  function createItem(name: string) {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    const span = document.createElement("span");
    span.textContent = name;
    const label = document.createElement("label");
    label.append(checkbox, span);
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    const item = document.createElement("li");
    item.append(label, remove);
    return item;
  }

  function add() {
    const name = text.value.trim();
    if (name === "") return;
    items.appendChild(createItem(name));
    text.value = "";
    refresh();
  }

  document.querySelector("#add")!.addEventListener("click", add);
  text.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter") add();
    if (event.key === "Escape") text.value = "";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    for (const checkbox of items.querySelectorAll("input")) checkbox.checked = true;
    refresh();
  });
  // One listener for all the items, those added later included.
  items.addEventListener("change", refresh);
  items.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (button === null) return;
    button.closest("li")?.remove();
    refresh();
  });
  refresh();
}
