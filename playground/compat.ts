// Native mode, with the compat addon: the todo list written for the DOM, on the page of compat.html.
import { createWebPageProvider } from "@solidora/web-page";
import { addon } from "@solidora/web-page-addon-compat";
import { startCompatTodoList } from "./compat-todo-list.ts";

startCompatTodoList(createWebPageProvider().use(addon()).asNative().create());
