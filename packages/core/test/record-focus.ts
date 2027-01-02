import type { IEventReceiver } from "../src/event-types.ts";
import type { AnyElement } from "../src/types.ts";

/** Writes the focus events of `elements` in `log`: they don't go to the page. */
export function recordFocus(
  log: string[],
  ...elements: readonly (IEventReceiver<"focused" | "unfocused"> & Pick<AnyElement, "id">)[]
): void {
  for (const element of elements) {
    element.on({ event: "focused", do: () => log.push(`focus:${element.id}`) });
    element.on({ event: "unfocused", do: () => log.push(`blur:${element.id}`) });
  }
}
