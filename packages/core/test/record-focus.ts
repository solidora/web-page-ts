import type { IOwnEventReceiver } from "../src/event-types.ts";
import type { AnyElement } from "../src/types.ts";

/** Writes the focus events of `elements` in `log`: they don't go to the page. */
export function recordFocus(
  log: string[],
  ...elements: readonly (IOwnEventReceiver & Pick<AnyElement, "id">)[]
): void {
  for (const element of elements) {
    element.onFocused(() => log.push(`focus:${element.id}`));
    element.onUnfocused(() => log.push(`blur:${element.id}`));
  }
}
