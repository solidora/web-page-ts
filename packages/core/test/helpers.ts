import type { IPageEventReceiver, IWebPageProvider, Shortcut } from "../src/index.ts";
import type { AnyElement, IFocusEventReceiver } from "../src/types.ts";

const nameOf = ({ id, kind }: AnyElement): string => id || kind;

/** Writes each event that `receiver` gets in `log`, e.g. `"click:save"` or `"keydown:body[s]"`. */
export function record(log: string[], receiver: IPageEventReceiver): void {
  const write = (type: string, target: AnyElement, detail = ""): void => {
    log.push(`${type}:${nameOf(target)}${detail}`);
  };
  const state = (target: AnyElement): string => {
    if (target.kind === "checkbox" || target.kind === "radio") return `=${target.checked}`;
    if (target.kind === "button") return "";
    return "value" in target ? `=${target.value}` : "";
  };
  receiver.onPointerDown(({ target }) => write("pointerdown", target));
  receiver.onPointerMove(({ target }) => write("pointermove", target));
  receiver.onPointerUp(({ target }) => write("pointerup", target));
  receiver.onClick(({ target }) => write("click", target, state(target)));
  receiver.onInput(({ target }) => write("input", target, state(target)));
  receiver.onChange(({ target }) => write("change", target, state(target)));
  receiver.onKeyDown(({ target, key }) => write("keydown", target, `[${key}]`));
  receiver.onKeyUp(({ target, key }) => write("keyup", target, `[${key}]`));
}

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

/** How often each of `shortcuts` is called on `page` while `act` runs. */
export function countShortcuts(
  page: IWebPageProvider,
  shortcuts: readonly Shortcut[],
  act: () => void,
): readonly Shortcut[] {
  const called: Shortcut[] = [];
  const listeners = shortcuts.map((shortcut) =>
    page.onKeyDown(shortcut, () => called.push(shortcut)),
  );
  act();
  for (const listener of listeners) listener.dispose();
  return called;
}
