import { writeFileSync } from "node:fs";
import { generateSpec } from "../lib/openapi.js";

const spec = generateSpec();
writeFileSync("openapi.json", JSON.stringify(spec, null, 2));
console.log("openapi.json generated");
