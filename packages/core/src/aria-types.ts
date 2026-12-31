import type { AriaRole } from "./aria-roles.ts";

/**
 * What an element says to assistive tools, such as screen readers. When the element doesn't have the
 * attribute, or has a wrong value, a boolean is `false`, a text is empty, and the rest is
 * `undefined`. Setting `undefined` removes any of them. A boolean that is set to `false` is written:
 * for `expanded`, "closed" isn't the same as "nothing to open".
 */
export interface IAriaAttributes {
  /** The id of the element inside that is the current one, while this one keeps the focus. */
  get activeDescendant(): string;
  set activeDescendant(value: string | undefined);
  /** The ids of what it acts on, with a space between them. */
  get controls(): string;
  set controls(value: string | undefined);
  /** The ids of what describes it. */
  get describedBy(): string;
  set describedBy(value: string | undefined);
  /** The ids of what says more about it. */
  get details(): string;
  set details(value: string | undefined);
  /** The ids of what says why its value is wrong. */
  get errorMessage(): string;
  set errorMessage(value: string | undefined);
  /** The ids of what to read next. */
  get flowTo(): string;
  set flowTo(value: string | undefined);
  /** The ids of what gives its name. */
  get labelledBy(): string;
  set labelledBy(value: string | undefined);
  /** The ids of what it contains for assistive tools, but not on the page. */
  get owns(): string;
  set owns(value: string | undefined);
  /**
   * What it is for assistive tools, e.g. `"menu"`, when its kind doesn't say it. This is the
   * attribute "role".
   */
  role: AriaRole | undefined;
  /** Whether a change is read with all that is around it. */
  get atomic(): boolean;
  set atomic(value: boolean | undefined);
  /** How a field suggests the end of what the user writes, e.g. `"list"`. */
  autoComplete: "inline" | "list" | "both" | "none" | undefined;
  /** Its name, in braille. */
  get brailleLabel(): string;
  set brailleLabel(value: string | undefined);
  /** What it is, in braille. */
  get brailleRoleDescription(): string;
  set brailleRoleDescription(value: string | undefined);
  /** Whether it is still changing. */
  get busy(): boolean;
  set busy(value: boolean | undefined);
  /** Whether it is checked. `"mixed"` is for a part of what it stands for. */
  get checked(): boolean | "mixed";
  set checked(value: boolean | "mixed" | undefined);
  /** How many columns the whole table has. */
  colCount: number | undefined;
  /** Its column in the whole table. */
  colIndex: number | undefined;
  /** Its column, as a text. */
  get colIndexText(): string;
  set colIndexText(value: string | undefined);
  /** How many columns it takes. */
  colSpan: number | undefined;
  /** Whether it is the current one, e.g. `"page"` for a link. */
  get current(): boolean | "page" | "step" | "location" | "date" | "time";
  set current(value: boolean | "page" | "step" | "location" | "date" | "time" | undefined);
  /** What describes it. */
  get description(): string;
  set description(value: string | undefined);
  /** Whether the user can't use it. Unlike `disabled`, it doesn't prevent anything. */
  get disabled(): boolean;
  set disabled(value: boolean | undefined);
  /** Whether what it opens is open. */
  get expanded(): boolean;
  set expanded(value: boolean | undefined);
  /** What it opens, e.g. `"menu"`. `true` is a menu too. */
  get hasPopup(): boolean | "menu" | "listbox" | "tree" | "grid" | "dialog";
  set hasPopup(value: boolean | "menu" | "listbox" | "tree" | "grid" | "dialog" | undefined);
  /** Whether assistive tools ignore it. */
  get hidden(): boolean;
  set hidden(value: boolean | undefined);
  /** Whether its value is wrong, or how, e.g. `"spelling"`. */
  get invalid(): boolean | "grammar" | "spelling";
  set invalid(value: boolean | "grammar" | "spelling" | undefined);
  /** The shortcuts to it, e.g. `"Control+S"`. */
  get keyShortcuts(): string;
  set keyShortcuts(value: string | undefined);
  /** Its name, when no text on the page gives it. */
  get label(): string;
  set label(value: string | undefined);
  /** Its level, e.g. of a title. */
  level: number | undefined;
  /** How soon its changes are read, e.g. `"polite"`. */
  live: "assertive" | "polite" | "off" | undefined;
  /** Whether the user can only use it while it is open. */
  get modal(): boolean;
  set modal(value: boolean | undefined);
  /** Whether it takes several lines. */
  get multiLine(): boolean;
  set multiLine(value: boolean | undefined);
  /** Whether several of its items can be selected. */
  get multiSelectable(): boolean;
  set multiSelectable(value: boolean | undefined);
  /** `"horizontal"` or `"vertical"`. */
  orientation: "horizontal" | "vertical" | undefined;
  /** An example of what to write in it. */
  get placeholder(): string;
  set placeholder(value: string | undefined);
  /** Its place in the whole list. */
  posInSet: number | undefined;
  /** Whether it is pressed. `"mixed"` is for a part of what it stands for. */
  get pressed(): boolean | "mixed";
  set pressed(value: boolean | "mixed" | undefined);
  /** Whether the user can't change its value. */
  get readOnly(): boolean;
  set readOnly(value: boolean | undefined);
  /** Which of its changes are read, e.g. `"additions"`. */
  relevant: "additions" | "removals" | "text" | "all" | "additions text" | undefined;
  /** Whether it needs a value. */
  get required(): boolean;
  set required(value: boolean | undefined);
  /** What it is, in words. */
  get roleDescription(): string;
  set roleDescription(value: string | undefined);
  /** How many rows the whole table has. */
  rowCount: number | undefined;
  /** Its row in the whole table. */
  rowIndex: number | undefined;
  /** Its row, as a text. */
  get rowIndexText(): string;
  set rowIndexText(value: string | undefined);
  /** How many rows it takes. */
  rowSpan: number | undefined;
  /** Whether it is selected. */
  get selected(): boolean;
  set selected(value: boolean | undefined);
  /** How many items the whole list has. */
  setSize: number | undefined;
  /** How it is sorted, e.g. `"ascending"`. */
  sort: "ascending" | "descending" | "none" | "other" | undefined;
  /** The highest value. */
  valueMax: number | undefined;
  /** The lowest value. */
  valueMin: number | undefined;
  /** Its value. */
  valueNow: number | undefined;
  /** Its value, as a text. */
  get valueText(): string;
  set valueText(value: string | undefined);
}
