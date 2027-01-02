import type { IElementEvent, IEventReceiver, IWebPageProvider } from "../src/index.ts";
import type { AnyElement } from "../src/types.ts";

type Recorded =
  | "click"
  | "keyDown"
  | "keyUp"
  | "pointerDown"
  | "pointerMove"
  | "pointerUp"
  | "valueChanged"
  | "valueChanging";

/** The name of each event, and what to write of its target. */
const EVENTS: readonly (readonly [string, Recorded, "state"?])[] = [
  ["pointerdown", "pointerDown"],
  ["pointermove", "pointerMove"],
  ["pointerup", "pointerUp"],
  ["click", "click", "state"],
  ["input", "valueChanging", "state"],
  ["change", "valueChanged", "state"],
  ["keydown", "keyDown"],
  ["keyup", "keyUp"],
];

function stateOf(target: AnyElement): string {
  if (target.kind === "checkbox" || target.kind === "radio") return `=${target.checked}`;
  if (target.kind === "button") return "";
  return "value" in target ? `=${target.value}` : "";
}

/** Writes each event that `page` gets in `log`, e.g. `"click:save"` or `"keydown:body[s]"`. */
export function record(log: string[], page: Pick<IWebPageProvider, "body">): void {
  const receiver: IEventReceiver<Recorded> = page.body;
  for (const [type, event, hasState] of EVENTS) {
    const write = (one: IElementEvent): void => {
      const { triggeringElement: target } = one;
      const key = "key" in one ? `[${String(one.key)}]` : "";
      log.push(`${type}:${target.id || target.kind}${hasState ? stateOf(target) : key}`);
    };
    receiver.on({ event, do: write });
  }
}
