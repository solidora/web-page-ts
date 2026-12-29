import { ARIA_ROLES } from "./aria-roles.ts";
import type { IAttributeType } from "./attribute-type.ts";
import { ANY_NUMBER, WHOLE_NUMBER } from "./number-types.ts";
import { BOOLEAN, choice, flag, openFlag, optional, TEXT } from "./text-types.ts";
import type { IAriaAttributes } from "./types.ts";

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
