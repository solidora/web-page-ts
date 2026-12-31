/** One style, up to the ";" that ends it: another one can be in quotes or in parentheses. */
const EACH_STYLE =
  /(?:[^;"'(\\]|\\.|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()"']|"[^"]*"|'[^']*')*\)|["'(\\])+/gs;

/** The name of a style, in lower case, and its value. */
function readStyle(style: string): readonly [name: string, value: string] | undefined {
  const [, name, value] = /^\s*([^\s:]+)\s*:\s*(.*?)\s*$/s.exec(style) ?? [];
  if (name === undefined || value === "") return undefined;
  return [name.startsWith("--") ? name : name.toLowerCase(), value];
}

/** Reads the text of a "style" attribute: the last value of each name, in lower case. */
export function readStyles(text: string): ReadonlyMap<string, string> {
  const styles = new Map<string, string>();
  for (const [one] of text.matchAll(EACH_STYLE)) {
    const style = readStyle(one);
    if (style === undefined) continue;
    // As in a browser, the last one is also the last in order.
    styles.delete(style[0]);
    styles.set(...style);
  }
  return styles;
}

/** Writes styles as a browser does. */
export const writeStyles = (styles: ReadonlyMap<string, string>): string =>
  Array.from(styles, ([name, value]) => `${name}: ${value};`).join(" ");

/** Splits `"red !important"` in its value and its priority. */
export function splitPriority(value: string): readonly [value: string, priority: string] {
  const [, important] = /^(.*?)\s*!\s*important\s*$/is.exec(value) ?? [];
  return important === undefined ? [value, ""] : [important, "important"];
}
