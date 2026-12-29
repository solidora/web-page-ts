import { ARIA_ROLES } from "./aria-roles.ts";
import type { IAriaAttributes } from "./types.ts";

/** How a property reads its attribute, and what it can be set to. */
export interface IAttributeType<T> {
  /** For the message of an error, after "must be". */
  readonly expected: string;
  readonly accepts: (value: unknown) => boolean;
  /** What a missing attribute is: `null`, as in the DOM. */
  readonly read: (text: string | null) => T;
}

const listOf = (values: readonly unknown[]): string =>
  `one of ${values.map((value) => JSON.stringify(value) ?? "undefined").join(", ")}`;

/** The choice that the text is, in any case. */
const findIn = <T extends string>(choices: readonly T[], text: string | null): T | undefined =>
  choices.find((choice) => choice === text?.toLowerCase());

const optional = <T extends string>(
  choices: readonly T[],
  expected: string,
): IAttributeType<T | undefined> => ({
  expected,
  accepts: (value) => value === undefined || choices.includes(value as T),
  read: (text) => findIn(choices, text),
});

const choice = <T extends string>(...choices: readonly T[]): IAttributeType<T | undefined> =>
  optional(choices, listOf([...choices, undefined]));

const flag = <T extends string>(...choices: readonly T[]): IAttributeType<boolean | T> => ({
  expected: listOf([true, false, ...choices]),
  accepts: (value) => typeof value === "boolean" || choices.includes(value as T),
  read: (text) => findIn(["true"], text) !== undefined || (findIn(choices, text) ?? false),
});

const BOOLEAN = flag<never>();

/** A flag for which the standard says that an unknown value is `true`. */
const openFlag = <T extends string>(...choices: readonly T[]): IAttributeType<boolean | T> => ({
  ...flag(...choices),
  read: (text) =>
    findIn(["", "false", "undefined"], text ?? "") === undefined && (findIn(choices, text) ?? true),
});

const number = (
  expected: string,
  isValid: (value: unknown) => boolean,
): IAttributeType<number | undefined> => ({
  expected: `${expected} or undefined`,
  accepts: (value) => value === undefined || isValid(value),
  read: (text) => {
    // An empty text would be 0.
    const value = Number(text?.trim() || Number.NaN);
    return isValid(value) ? value : undefined;
  },
});

const ANY_NUMBER = number("a number", Number.isFinite);
const WHOLE_NUMBER = number("a whole number", Number.isInteger);

const TEXT: IAttributeType<string> = {
  expected: "a string",
  accepts: (value) => typeof value === "string",
  read: (text) => text ?? "",
};

export const ARIA_ATTRIBUTES: {
  readonly [P in keyof IAriaAttributes]: IAttributeType<IAriaAttributes[P]>;
} = {
  role: optional(ARIA_ROLES, "a role of the ARIA standard or undefined"),
  ariaAtomic: BOOLEAN,
  ariaAutoComplete: choice("inline", "list", "both", "none"),
  ariaBrailleLabel: TEXT,
  ariaBrailleRoleDescription: TEXT,
  ariaBusy: BOOLEAN,
  ariaChecked: flag("mixed"),
  ariaColCount: WHOLE_NUMBER,
  ariaColIndex: WHOLE_NUMBER,
  ariaColIndexText: TEXT,
  ariaColSpan: WHOLE_NUMBER,
  ariaCurrent: openFlag("page", "step", "location", "date", "time"),
  ariaDescription: TEXT,
  ariaDisabled: BOOLEAN,
  ariaExpanded: BOOLEAN,
  ariaHasPopup: flag("menu", "listbox", "tree", "grid", "dialog"),
  ariaHidden: BOOLEAN,
  ariaInvalid: openFlag("grammar", "spelling"),
  ariaKeyShortcuts: TEXT,
  ariaLabel: TEXT,
  ariaLevel: WHOLE_NUMBER,
  ariaLive: choice("assertive", "polite", "off"),
  ariaModal: BOOLEAN,
  ariaMultiLine: BOOLEAN,
  ariaMultiSelectable: BOOLEAN,
  ariaOrientation: choice("horizontal", "vertical"),
  ariaPlaceholder: TEXT,
  ariaPosInSet: WHOLE_NUMBER,
  ariaPressed: flag("mixed"),
  ariaReadOnly: BOOLEAN,
  ariaRelevant: choice("additions", "removals", "text", "all", "additions text"),
  ariaRequired: BOOLEAN,
  ariaRoleDescription: TEXT,
  ariaRowCount: WHOLE_NUMBER,
  ariaRowIndex: WHOLE_NUMBER,
  ariaRowIndexText: TEXT,
  ariaRowSpan: WHOLE_NUMBER,
  ariaSelected: BOOLEAN,
  ariaSetSize: WHOLE_NUMBER,
  ariaSort: choice("ascending", "descending", "none", "other"),
  ariaValueMax: ANY_NUMBER,
  ariaValueMin: ANY_NUMBER,
  ariaValueNow: ANY_NUMBER,
  ariaValueText: TEXT,
};
