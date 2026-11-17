// Validate the live-events specification against AsyncAPI 3.0.
// Run from the repo root: pnpm validate:asyncapi
import { readFile } from "node:fs/promises";
import { Parser } from "@asyncapi/parser";

const specPath = new URL("../docs/api/letsgo-asyncapi.yaml", import.meta.url);
const source = await readFile(specPath, "utf8");
const { document, diagnostics } = await new Parser().parse(source);

const errors = diagnostics.filter((d) => d.severity === 0);
const warnings = diagnostics.filter((d) => d.severity === 1);
for (const d of [...errors, ...warnings]) {
  const level = d.severity === 0 ? "ERROR" : "WARN";
  console.log(`${level} ${d.code}: ${d.message} at ${JSON.stringify(d.path)}`);
}

if (!document || errors.length > 0) {
  console.error(`AsyncAPI spec is invalid: ${errors.length} error(s)`);
  process.exit(1);
}
console.log(
  `AsyncAPI spec is valid: letsgo-asyncapi.yaml (${warnings.length} warning(s))`,
);
