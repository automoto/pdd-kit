// For PAL's Windows package: writes licenses/<package>/SOURCE.txt for each MSYS2 package under the LGPL that the package
// bundles a DLL of, naming its exact source from <sources JSON> (palWindowsSources: package, version, file, url, sha256;
// the release carries each file): `node msys2-sources.mjs <stage> <sources JSON>`, with one line a DLL on stdin:
// <DLL>\t<package>\t<installed version>\t<licenses, joined by |>. MSYS2 keeps no pinned install, so a package whose
// installed version isn't the pinned source's, or one with no pinned source, stops the build.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { needsSource, sourceNote } from "./sources.mjs";

const [stage, sourcesJson] = process.argv.slice(2);
const sources = JSON.parse(sourcesJson);
const packages = new Map();
for (const line of readFileSync(0, "utf8").split("\n").filter(Boolean)) {
  const columns = line.split("\t");
  if (columns.length !== 4 || columns.some(column => column === "")) {
    process.stderr.write(`msys2-sources.mjs: expected <DLL>\\t<package>\\t<version>\\t<licenses>, read: ${line}\n`);
    process.exit(1);
  }
  const [dll, name, version, licenses] = columns;
  const known = packages.get(name) ?? { name, version, licenses: licenses.split("|"), files: [] };
  known.files.push(dll);
  packages.set(name, known);
}
const problems = [];
for (const { name, version, licenses, files } of packages.values()) {
  if (!needsSource(licenses)) continue;
  const license = licenses.filter(entry => !entry.startsWith("documentation:")).map(entry => entry.replace(/^spdx:/, "")).join(", ");
  const own = sources.filter(source => source.package === name);
  if (own.length === 0) problems.push(`${name} (${license}) needs its source in the release, and no pin names it`);
  else if (own.some(source => source.version !== version)) problems.push(`MSYS2 installed ${name} ${version}, and the source the release carries is for ${own.map(source => source.version).join(", ")}: pin the source of ${version}`);
  else {
    mkdirSync(join(stage, "licenses", name), { recursive: true });
    writeFileSync(join(stage, "licenses", name, "SOURCE.txt"), sourceNote({ name, version, license, origin: "MSYS2's UCRT64 package", files, sources: own }));
  }
}
if (problems.length > 0) {
  process.stderr.write(`msys2-sources.mjs: ${problems.join("; ")}\n`);
  process.exit(1);
}
