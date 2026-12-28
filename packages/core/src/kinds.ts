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

const PLAIN_KINDS: Readonly<Record<PlainElementKind, true>> = {
  a: true,
  abbr: true,
  address: true,
  area: true,
  article: true,
  aside: true,
  audio: true,
  b: true,
  bdi: true,
  bdo: true,
  blockquote: true,
  body: true,
  br: true,
  canvas: true,
  caption: true,
  cite: true,
  code: true,
  col: true,
  colgroup: true,
  data: true,
  datalist: true,
  dd: true,
  del: true,
  details: true,
  dfn: true,
  dialog: true,
  div: true,
  dl: true,
  dt: true,
  em: true,
  embed: true,
  fieldset: true,
  figcaption: true,
  figure: true,
  footer: true,
  form: true,
  h1: true,
  h2: true,
  h3: true,
  h4: true,
  h5: true,
  h6: true,
  header: true,
  hgroup: true,
  hr: true,
  i: true,
  iframe: true,
  img: true,
  ins: true,
  kbd: true,
  label: true,
  legend: true,
  li: true,
  main: true,
  map: true,
  mark: true,
  menu: true,
  meter: true,
  nav: true,
  object: true,
  ol: true,
  optgroup: true,
  output: true,
  p: true,
  picture: true,
  pre: true,
  progress: true,
  q: true,
  rp: true,
  rt: true,
  ruby: true,
  s: true,
  samp: true,
  search: true,
  section: true,
  small: true,
  source: true,
  span: true,
  strong: true,
  sub: true,
  summary: true,
  sup: true,
  table: true,
  tbody: true,
  td: true,
  tfoot: true,
  th: true,
  thead: true,
  time: true,
  tr: true,
  track: true,
  u: true,
  ul: true,
  var: true,
  video: true,
  wbr: true,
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

const CONTROL_KINDS: Readonly<Record<ControlKind, true>> = {
  button: true,
  checkbox: true,
  input: true,
  option: true,
  radio: true,
  select: true,
  textarea: true,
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
