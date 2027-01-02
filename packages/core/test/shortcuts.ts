import type { IWebPageProvider, Shortcut } from "../src/index.ts";

/** How often each of `shortcuts` is called on `page` while `act` runs. */
export function countShortcuts(
  page: IWebPageProvider,
  shortcuts: readonly Shortcut[],
  act: () => void,
): readonly Shortcut[] {
  const called: Shortcut[] = [];
  const listeners = shortcuts.map((shortcut) =>
    page.body.on({ event: "keyDown", key: shortcut, do: () => called.push(shortcut) }),
  );
  act();
  for (const listener of listeners) listener.dispose();
  return called;
}
