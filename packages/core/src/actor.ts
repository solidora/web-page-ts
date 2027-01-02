import type { Action, ActionName, IActor, IActions, ResultOf } from "./actor-types.ts";
import { assertObject, describe } from "./validation.ts";

type WithOf<N extends ActionName> = IActions[N]["input"]["with"];

/** What does each action, from what goes with it. */
export type Performers<N extends ActionName> = {
  readonly [K in N]: (value: WithOf<K>) => undefined extends ResultOf<K> ? void : ResultOf<K>;
};

/** The actor that does these actions on `place`, e.g. "this button". */
export function actorOf<N extends ActionName>(
  place: string,
  performers: Partial<Performers<ActionName>>,
): IActor<N> {
  const performOne = (one: Action): unknown => {
    assertObject("The action", one);
    const { action } = one;
    if (!Object.hasOwn(performers, action)) {
      const known = Object.keys(performers).map(describe).join(", ");
      throw new TypeError(
        `On ${place}, the action must be one of ${known}, not ${describe(action)}`,
      );
    }
    return (performers[action] as (value: unknown) => unknown)(one.with);
  };
  const perform = (actions: Action | readonly Action[]): unknown =>
    Array.isArray(actions) ? Object.freeze(actions.map(performOne)) : performOne(actions as Action);
  return Object.freeze({ perform }) as unknown as IActor<N>;
}
