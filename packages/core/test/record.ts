import type { IPageEventReceiver } from "../src/index.ts";
import type { AnyElement } from "../src/types.ts";

/** The method that listens to each event, and what to write of its target. */
const EVENTS = {
  pointerdown: ["onPointerDown"],
  pointermove: ["onPointerMove"],
  pointerup: ["onPointerUp"],
  click: ["onClick", "state"],
  input: ["onValueChanging", "state"],
  change: ["onValueChanged", "state"],
  keydown: ["onKeyDown"],
  keyup: ["onKeyUp"],
} as const;

function stateOf(target: AnyElement): string {
  if (target.kind === "checkbox" || target.kind === "radio") return `=${target.checked}`;
  if (target.kind === "button") return "";
  return "value" in target ? `=${target.value}` : "";
}

/** Writes each event that `receiver` gets in `log`, e.g. `"click:save"` or `"keydown:body[s]"`. */
export function record(log: string[], receiver: IPageEventReceiver): void {
  for (const [type, [method, hasState]] of Object.entries(EVENTS)) {
    const listen: IPageEventReceiver["onClick"] = receiver[method as "onClick"].bind(receiver);
    listen((event) => {
      const { target } = event;
      const key = "key" in event ? `[${String(event.key)}]` : "";
      log.push(`${type}:${target.id || target.kind}${hasState ? stateOf(target) : key}`);
    });
  }
}
