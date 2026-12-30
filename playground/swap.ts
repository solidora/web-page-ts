// Native mode: the long list, on the page that swap.html describes.
import { createWebPageProvider } from "@solidora/web-page";
import { type Measure, startLongList } from "./long-list.ts";

// Until the browser has computed the place of everything, and is ready to draw.
const measure: Measure = (change) =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      const start = performance.now();
      change();
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => resolve(performance.now() - start);
      port2.postMessage("");
    });
  });

await startLongList(createWebPageProvider().asNative().create(), measure);
