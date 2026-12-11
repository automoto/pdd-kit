// What PAL's build needs to ship the source of a library it bundles, for conda-licenses.mjs (darwin-x64) and
// msys2-sources.mjs (Windows).

/**
 * Whether a package's licenses ask the release to carry its source beside the binary: some license, read as an SPDX
 * expression (AND binds tighter than OR), can't be met without a GPL-family license (GPL, LGPL or AGPL, SPDX or the
 * loose names conda-forge sometimes records, such as "LGPLv2.1"). GCC's runtime library exception frees what it covers.
 * MSYS2's "spdx:" prefix is dropped, and a "documentation:" license covers only documentation, which the package
 * doesn't ship. A license that is missing, empty or not well formed (unbalanced parentheses, or an empty alternative or
 * part, as "spdx:" alone or "LGPL-2.1-only OR ") fails closed: it asks for the source.
 */
export function needsSource(licenses) {
  return licenses.some(license => {
    if (typeof license !== "string" || license.trim() === "") return true;
    if (license.startsWith("documentation:")) return false;
    let tree;
    try {
      tree = parse(license.replace(/^spdx:/, ""));
    } catch {
      return true;
    }
    return copyleft(tree);
  });
}

/**
 * The expression as a tree of OR choices, AND parts and single licenses (AND binds tighter than OR, parentheses group),
 * read whole before any of it decides anything, so a malformed piece fails wherever the expression puts it. It throws on
 * an empty expression, choice or part, a dangling operator, and unbalanced parentheses.
 */
function parse(expression) {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let at = 0;
  const operator = word => tokens[at]?.toUpperCase() === word;
  const choice = () => {
    const parts = [part()];
    while (operator("AND")) {
      at++;
      parts.push(part());
    }
    return parts.length > 1 ? { and: parts } : parts[0];
  };
  const either = () => {
    const choices = [choice()];
    while (operator("OR")) {
      at++;
      choices.push(choice());
    }
    return choices.length > 1 ? { or: choices } : choices[0];
  };
  const part = () => {
    if (tokens[at] === "(") {
      at++;
      const inner = either();
      if (tokens[at] !== ")") throw new Error(`unbalanced parentheses in ${expression}`);
      at++;
      return inner;
    }
    const words = [];
    while (at < tokens.length && tokens[at] !== "(" && tokens[at] !== ")" && !operator("AND") && !operator("OR")) words.push(tokens[at++]);
    if (words.length === 0) throw new Error(`a license missing in ${expression}`);
    return { license: words.join(" ") };
  };
  const tree = either();
  if (at !== tokens.length) throw new Error(`${tokens[at]} out of place in ${expression}`);
  return tree;
}

/** Whether the parsed expression can't be met without a GPL-family license. */
function copyleft(tree) {
  if (tree.or) return tree.or.every(copyleft);
  if (tree.and) return tree.and.some(copyleft);
  if (/\bWITH\s+GCC-exception\b/i.test(tree.license)) return false;
  return /GPL/i.test(tree.license);
}

/**
 * licenses/<package>/SOURCE.txt for a library the package bundles under the LGPL: where its exact source is, which the
 * tool set release carries, and that the person may relink.
 */
export function sourceNote({ name, version, license, origin, files, sources }) {
  return [
    `${name} ${version} (${license}), ${origin}, is in this package as ${files.join(", ")}.`,
    "Its complete source is in the same pdd-kit tool set release as this package, unchanged:",
    ...sources.map(source => `- ${source.file}, from ${source.url}, SHA-256 ${source.sha256}`),
    `You may modify ${name} and relink: build it from this source, changed or not, and put your build in place of`,
    `${files.join(", ")}. The programs here load it as a shared library, so they use yours with no other change.`,
    "",
  ].join("\n");
}
