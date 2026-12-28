/** Kinds with nothing of their own. */
export type PlainElementKind =
  | "a"
  | "abbr"
  | "address"
  | "area"
  | "article"
  | "aside"
  | "audio"
  | "b"
  | "bdi"
  | "bdo"
  | "blockquote"
  | "body"
  | "br"
  | "canvas"
  | "caption"
  | "cite"
  | "code"
  | "col"
  | "colgroup"
  | "data"
  | "datalist"
  | "dd"
  | "del"
  | "details"
  | "dfn"
  | "dialog"
  | "div"
  | "dl"
  | "dt"
  | "em"
  | "embed"
  | "fieldset"
  | "figcaption"
  | "figure"
  | "footer"
  | "form"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "header"
  | "hgroup"
  | "hr"
  | "i"
  | "iframe"
  | "img"
  | "ins"
  | "kbd"
  | "label"
  | "legend"
  | "li"
  | "main"
  | "map"
  | "mark"
  | "menu"
  | "meter"
  | "nav"
  | "object"
  | "ol"
  | "optgroup"
  | "output"
  | "p"
  | "picture"
  | "pre"
  | "progress"
  | "q"
  | "rp"
  | "rt"
  | "ruby"
  | "s"
  | "samp"
  | "search"
  | "section"
  | "small"
  | "source"
  | "span"
  | "strong"
  | "sub"
  | "summary"
  | "sup"
  | "table"
  | "tbody"
  | "td"
  | "tfoot"
  | "th"
  | "thead"
  | "time"
  | "tr"
  | "track"
  | "u"
  | "ul"
  | "var"
  | "video"
  | "wbr";

// Only the keys matter: a record, so that the compiler notices a missing kind.
const PLAIN_KINDS: Readonly<Record<PlainElementKind, null>> = {
  a: null,
  abbr: null,
  address: null,
  area: null,
  article: null,
  aside: null,
  audio: null,
  b: null,
  bdi: null,
  bdo: null,
  blockquote: null,
  body: null,
  br: null,
  canvas: null,
  caption: null,
  cite: null,
  code: null,
  col: null,
  colgroup: null,
  data: null,
  datalist: null,
  dd: null,
  del: null,
  details: null,
  dfn: null,
  dialog: null,
  div: null,
  dl: null,
  dt: null,
  em: null,
  embed: null,
  fieldset: null,
  figcaption: null,
  figure: null,
  footer: null,
  form: null,
  h1: null,
  h2: null,
  h3: null,
  h4: null,
  h5: null,
  h6: null,
  header: null,
  hgroup: null,
  hr: null,
  i: null,
  iframe: null,
  img: null,
  ins: null,
  kbd: null,
  label: null,
  legend: null,
  li: null,
  main: null,
  map: null,
  mark: null,
  menu: null,
  meter: null,
  nav: null,
  object: null,
  ol: null,
  optgroup: null,
  output: null,
  p: null,
  picture: null,
  pre: null,
  progress: null,
  q: null,
  rp: null,
  rt: null,
  ruby: null,
  s: null,
  samp: null,
  search: null,
  section: null,
  small: null,
  source: null,
  span: null,
  strong: null,
  sub: null,
  summary: null,
  sup: null,
  table: null,
  tbody: null,
  td: null,
  tfoot: null,
  th: null,
  thead: null,
  time: null,
  tr: null,
  track: null,
  u: null,
  ul: null,
  var: null,
  video: null,
  wbr: null,
};

/** Kinds that the user acts on. */
export type ControlKind =
  | "button"
  | "checkbox"
  | "input"
  | "option"
  | "radio"
  | "select"
  | "textarea";

const CONTROL_KINDS: Readonly<Record<ControlKind, null>> = {
  button: null,
  checkbox: null,
  input: null,
  option: null,
  radio: null,
  select: null,
  textarea: null,
};

const KINDS: ReadonlySet<unknown> = new Set([
  ...Object.keys(PLAIN_KINDS),
  ...Object.keys(CONTROL_KINDS),
]);

const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

export const isKind = (value: unknown): value is PlainElementKind | ControlKind => KINDS.has(value);

/** The tag name of a kind: "checkbox" and "radio" are inputs, in HTML. */
export const tagNameOf = (kind: string): string =>
  kind === "checkbox" || kind === "radio" ? "input" : kind;

/** What an input of this "type" attribute is. */
export function inputKindOf(type: string | null): "checkbox" | "input" | "radio" {
  const lowerCased = type?.toLowerCase();
  return lowerCased === "checkbox" || lowerCased === "radio" ? lowerCased : "input";
}

/** The kind of `element`, or `undefined` when it isn't one of ours, such as an SVG element. */
export function kindOf(element: {
  readonly localName: string;
  readonly namespaceURI: string | null;
  getAttribute(name: string): string | null;
}): PlainElementKind | ControlKind | undefined {
  if (element.namespaceURI !== HTML_NAMESPACE) return undefined;
  const { localName } = element;
  if (localName === "input") return inputKindOf(element.getAttribute("type"));
  return isKind(localName) ? localName : undefined;
}

export { HTML_NAMESPACE };
