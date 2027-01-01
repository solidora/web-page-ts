/**
 * The DOM's own names and types on a native page: `page.compat.document`.
 * @module
 */
import { addon } from "./native-addon.ts";

export type { ICompatApi, WithCompatApi } from "./types.ts";
export { addon };
export default addon;
