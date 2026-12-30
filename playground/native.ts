// Native mode, for production: the page of the browser, which index.html describes. You are the user.
import { createWebPageProvider } from "@solidora/web-page";
import { startTodoList } from "./todo-list.ts";

startTodoList(createWebPageProvider().asNative().create());
