import type { AnyElement, IFocusEventReceiver } from "../src/types.ts";

/** Writes the focus events of `elements` in `log`: they don't go to the page. */
export function recordFocus(
  log: string[],
  ...elements: readonly (IFocusEventReceiver & Pick<AnyElement, "id">)[]
): void {
  for (const element of elements) {
    element.onFocus(() => log.push(`focus:${element.id}`));
    element.onBlur(() => log.push(`blur:${element.id}`));
  }
}
