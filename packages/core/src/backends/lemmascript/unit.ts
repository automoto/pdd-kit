import { extname } from "node:path";

import type { Unit } from "../types.ts";

export const typeScriptExtensions = [".ts", ".mts", ".cts"];
export const sourcePath = (unit: Pick<Unit, "source">) => unit.source.split("::")[0] ?? unit.source;
export const isTypeScript = (file: string) => typeScriptExtensions.includes(extname(file));

/** The TypeScript files a unit covers: its source file and each of its files that is TypeScript. */
export const unitFiles = (unit: Pick<Unit, "source" | "files">) => [...new Set([sourcePath(unit), ...unit.files].filter(isTypeScript))];
