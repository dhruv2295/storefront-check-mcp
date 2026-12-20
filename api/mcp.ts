import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { handler } from "../src/http.js";
import { createChecker } from "../src/lookup.js";
import { makeServer } from "../src/connector.js";

const check = createChecker();
const widget = readFileSync(resolve(process.cwd(), "generated/widget.html"), "utf8");

export default handler(() => makeServer(check, widget));
