import type { IWebPageProvider, WebPageElements } from "@solidora/web-page";

const ROWS = 1000;

/** Runs `change`, and gives how long it took to show, in milliseconds. */
export type Measure = (change: () => void) => Promise<number>;

// Your application code: it shows the next version of a long list, on the spot or with a swap.
export async function startLongList(page: IWebPageProvider, measure: Measure) {
  const draw = page.getElement("button#draw");
  const swap = page.getElement("button#swap");
  let version = 1;
  let drawCount = 0;
  let swapCount = 0;

  function fill(section: WebPageElements["section"], shown: number) {
    const note = page.createElement("input");
    // With the same id in both versions, a swap keeps what you typed.
    note.id = "note";
    note.placeholder = "Type here, then swap";
    const list = page.createElement("ul");
    for (let row = 1; row <= ROWS; row++) {
      const item = page.createElement("li");
      item.textContent = `Row ${row}, version ${shown}`;
      if ((row + shown) % 3 === 0) item.classList.add("marked");
      list.append(item);
    }
    section.append(note, list);
  }

  // The next version is drawn in advance, while you still see and use the current one.
  const prepare = () =>
    page.getElement("section#list").prepareSwap((next) => fill(next, version + 1));

  async function show(name: string, change: () => void) {
    draw.disabled = swap.disabled = true;
    const duration = await measure(change);
    page.getElement("p#watermark").textContent = `${name} (${duration.toFixed(2)}ms)`;
    version++;
    prepared = await prepare();
    draw.disabled = swap.disabled = false;
  }

  draw.onClick(() => {
    prepared.dispose();
    return show(`draw ${++drawCount}`, () => {
      const section = page.getElement("section#list");
      section.textContent = "";
      fill(section, version + 1);
    });
  });
  swap.onClick(() => show(`swap ${++swapCount}`, () => prepared.swap()));

  fill(page.getElement("section#list"), version);
  let prepared = await prepare();
  draw.disabled = swap.disabled = false;
}
