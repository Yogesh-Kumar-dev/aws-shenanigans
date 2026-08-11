import { writeFileSync } from "node:fs";
import { convert } from "openapi-to-postmanv2";
import { generateSpec } from "../lib/openapi.js";

const spec = generateSpec();

writeFileSync("openapi.json", JSON.stringify(spec, null, 2));
console.log("openapi.json generated");

convert({ type: "json", data: spec }, {}, (err, result) => {
  if (err || !result) {
    console.error("Failed to generate postman collection:", err);
    process.exit(1);
  }
  if (result.result && result.output?.[0]?.data) {
    writeFileSync("postman.json", JSON.stringify(result.output[0].data, null, 2));
    console.log("postman.json generated");
  } else {
    console.error("Conversion failed:", result.reason);
    process.exit(1);
  }
});
