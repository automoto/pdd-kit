import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { fileURLToPath } from "node:url";

/**
 * Node strips types from TypeScript files, but refuses to for a file under node_modules, and PDD Kit's packages ship as
 * TypeScript. This lets Node load them anyway: the files of this checkout, and `@githubnext/pdd-kit-*` packages wherever
 * npm installed them. Bun loads TypeScript everywhere and has no load hooks, so there it does nothing.
 */
const packageRoot = new URL("./", import.meta.url).href;

const ownTypeScript = url => {
  if (!url.startsWith("file:") || !url.endsWith(".ts")) return false;
  if (url.startsWith(packageRoot) && !url.slice(packageRoot.length).includes("node_modules/")) return true;
  return /\/node_modules\/@githubnext\/pdd-kit(?:-[a-z-]+)?\/(?!.*\/node_modules\/)/.test(url);
};

if (typeof nodeModule.registerHooks === "function") {
  nodeModule.registerHooks({
    load(url, context, nextLoad) {
      if (!ownTypeScript(url)) return nextLoad(url, context);
      return { format: "module", source: nodeModule.stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8")), shortCircuit: true };
    },
  });
}
