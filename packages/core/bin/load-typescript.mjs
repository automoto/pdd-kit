import * as nodeModule from "node:module";

if (!process.features.typescript || typeof import.meta.main !== "boolean" ||
    typeof nodeModule.registerHooks !== "function" || typeof nodeModule.stripTypeScriptTypes !== "function") {
  process.stderr.write(`PDD Kit needs Node.js with built-in TypeScript support and module hooks. Check NODE_OPTIONS or install a current Node.js LTS. Running Node.js ${process.versions.node} (${process.execPath}).\n`);
  process.exit(1);
}

// The pdd-kit command keeps its output its own: Node's one warning that stripping types is experimental isn't for its user.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const text = typeof warning === "string" ? warning : warning?.message ?? "";
  if (text.includes("stripTypeScriptTypes")) return;
  return emitWarning.call(process, warning, ...rest);
};

await import("../register-typescript.mjs");
