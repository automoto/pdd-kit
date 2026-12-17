import { posix, sep } from "node:path";

import { fromRelative } from "../../path-rules.ts";
import { legacyRoot, modelSuffix } from "../layout.ts";
import type { Unit } from "../types.ts";
import { tlaModuleName } from "../unit-rules.ts";
import { configFolders } from "./tla-backend-rules.ts";

export { tlaModuleName };

export const previousRoot = "models/tla";
export const verifiedRoot = legacyRoot("tla");

type ModelUnit = Pick<Unit, "name" | "source" | "files">;

function localFolder(file: string): string | undefined {
  const parts = file.split("/");
  const unit = parts.findIndex(part => part.endsWith(modelSuffix));
  if (unit >= 0) return parts.slice(0, unit + 1).join("/");
  if (file.startsWith(`${previousRoot}/`) || file.startsWith(`${verifiedRoot}/`)) return undefined;
  return file.endsWith(".tla") || file.endsWith(".cfg") ? posix.dirname(file) : undefined;
}

export function tlaUnitFolders(unit: ModelUnit): string[] {
  const files = [unit.source.split("::")[0]!, ...unit.files].map(file => fromRelative(file, false, sep) ?? file);
  const source = files[0]!;
  const local = files.map(localFolder).filter(folder => folder !== undefined);
  const earlier = configFolders(files, previousRoot, verifiedRoot, "", "").filter(Boolean);
  if (local.length || earlier.length) return [...new Set([...local, ...earlier])];

  const name = tlaModuleName(unit.name);
  const owner = source === "<source file>" ? "<owner>" : posix.dirname(source);
  return [posix.join(owner, `${name}${modelSuffix}`), `${previousRoot}/${name}`, `${verifiedRoot}/${name}`];
}
