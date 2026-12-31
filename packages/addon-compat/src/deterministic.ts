/**
 * The DOM's own names and types on a page in memory, for tests: `page.compat.document`.
 * @module
 */
import { addon } from "./memory-addon.ts";

export type { ICompatApi, WithCompatApi } from "./types.ts";
export { addon };
export default addon;
