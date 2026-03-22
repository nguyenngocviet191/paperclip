import { fileURLToPath } from "node:url";
import path from "node:path";

const url = "file:///f:/Project/paperclip/packages/db/src/migration-runtime.ts";
console.log("URL:", url);
console.log(".. :", new URL("..", url).href);
console.log("../.. :", new URL("../..", url).href);
console.log("../../../server :", new URL("../../../server", url).href);
