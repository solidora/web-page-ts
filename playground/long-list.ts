import type { IWebPageProvider, WebPageElements } from "@solidora/web-page";

const ROWS = 1000;

/** Runs `change`, and gives how long it took to show, in milliseconds. */
export type Measure = (change: () => void) => Promise<number>;

// Your application code: it shows the next version of a long list, on the spot or with a swap.
export async function startLongList(page: IWebPageProvider, measure: Measure) {
  const draw = page.get("button#draw");
  const swap = page.get("button#swap");
  let version = 1;
  let drawCount = 0;
  let swapCount = 0;

  function fill(section: WebPageElements["section"], shown: number) {
    // With the same id in both versions, a swap keeps what you typed.
    section.content.add("input", { id: "note", placeholder: "Type here, then swap" });
    section.content.add("ul", (list) => {
      for (let row = 1; row <= ROWS; row++) {
        list.with("li", { class: (row + shown) % 3 === 0 ? "marked" : undefined }, (item) =>
          item.withText(`Row ${row}, version ${shown}`),
        );
      }
    });
  }

  // The next version is drawn in advance, while you still see and use the current one.
  const prepare = () => page.get("section#list").prepareSwap((next) => fill(next, version + 1));

  async function show(name: string, change: () => void) {
    draw.disabled = swap.disabled = true;
    const duration = await measure(change);
    page.get("p#watermark").content.text = `${name} (${duration.toFixed(2)}ms)`;
    version++;
    prepared = await prepare();
    draw.disabled = swap.disabled = false;
  }

  draw.onClick(() => {
    prepared.dispose();
    return show(`draw ${++drawCount}`, () => {
      const section = page.get("section#list");
      section.content.clear();
      fill(section, version + 1);
    });
  });
  swap.onClick(() => show(`swap ${++swapCount}`, () => prepared.swap()));

  fill(page.get("section#list"), version);
  let prepared = await prepare();
  draw.disabled = swap.disabled = false;
}
