import assert from "node:assert/strict";
import { test } from "node:test";
import { configFileOf, configFolders, modelIndex, optionValue, specIndex, tlcOptions } from "../src/backends/tla/tla-backend-rules.ts";

// The TLA+ backend's rules are proved on text Lean can hold, which is well-formed. These run them in Node, as the tlc and
// cfg tools and the TLC check run them, against the code they replaced, on arguments and paths that also hold astral
// characters, unpaired surrogates and surrogates out of order.

const words = ["--config", "--out", "Spec.tla", "MC.cfg", "-workers", "4", ".tla", "tla", "x.TLA", "Spec.tlax", "--", "-", "--configx",
  "😀.tla", "\uD800.tla", "\uDE00\uD83D", "é.tla", "e\u0301.tla", "Spec.tla\n", ""];

function lists(length: number): string[][] {
  if (length === 0) return [[]];
  return lists(length - 1).flatMap(list => words.map(word => [...list, word]));
}

const argumentLists = [0, 1, 2, 3].flatMap(lists);

// The code the rules replaced, as tools.ts had it.
const before = {
  optionValue: (args: readonly string[], name: string) => {
    const at = args.indexOf(name);
    return at === -1 ? undefined : args[at + 1];
  },
  spec: (args: readonly string[]) => args.filter((argument, index) => argument !== "--config" && args[index - 1] !== "--config").find(argument => argument.endsWith(".tla")),
  options: (args: readonly string[], spec: string) => args.filter((argument, index) => argument !== "--config" && args[index - 1] !== "--config").filter(argument => argument !== spec),
  configFile: (path: string) => path.replace(/\.tla$/, ".cfg"),
  model: (args: readonly string[]) => args.find((argument, index) => !argument.startsWith("--") && args[index - 1] !== "--out"),
  folders: (files: readonly string[], root: string, legacyRoot: string, unitFolder: string, legacyFolder: string) => {
    const folders = [...new Set(files.flatMap(file => [root, legacyRoot].flatMap(top => {
      const path = file.replaceAll("\\", "/");
      const folder = path.startsWith(`${top}/`) ? path.slice(top.length + 1).split("/") : [];
      return folder.length > 1 ? [`${top}/${folder[0]}`] : [];
    })))];
    return folders.length ? folders : [unitFolder, legacyFolder];
  },
};

test("the option rule gives each option the value the code it replaced gave, on every argument list", () => {
  for (const args of argumentLists) {
    for (const name of ["--config", "--out"]) {
      const value = optionValue(args, name);
      const old = before.optionValue(args, name);
      assert.deepEqual(value, old === undefined ? { given: false, value: "" } : { given: true, value: old }, JSON.stringify([args, name]));
    }
  }
});

test("the spec rule and the options rule pick the spec and TLC's arguments the code they replaced picked", () => {
  for (const args of argumentLists) {
    const at = specIndex(args, "--config");
    const spec = before.spec(args);
    assert.equal(at < 0 ? undefined : args[at], spec, JSON.stringify(args));
    if (spec !== undefined) assert.deepEqual(tlcOptions(args, "--config", spec), before.options(args, spec), JSON.stringify(args));
  }
});

test("the configuration file rule names the file the code it replaced named", () => {
  for (const word of words) for (const path of [word, `/w/${word}`, `${word}${word}`]) assert.equal(configFileOf(path), before.configFile(path), JSON.stringify(path));
});

test("the model rule picks the argument the code it replaced picked", () => {
  for (const args of argumentLists) {
    const at = modelIndex(args, "--out");
    assert.equal(at < 0 ? undefined : args[at], before.model(args), JSON.stringify(args));
  }
});

const segments = ["models", "tla", "verified", "models/tla", "verified/tla", "Handshake", "😀", "\uD83D", "Spec.tla", "", "models\\tla", "tlax"];

test("the configuration rule picks the folders the code it replaced picked, on paths written with slashes or backslashes", () => {
  const paths = segments.flatMap(a => segments.flatMap(b => [`${a}/${b}`, `${a}/${b}/x.tla`, `${a}\\${b}\\x.tla`]));
  for (let at = 0; at + 3 <= paths.length; at += 3) {
    const files = paths.slice(at, at + 3);
    const folders = configFolders(files.map(file => file.replaceAll("\\", "/")), "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit");
    assert.deepEqual(folders, before.folders(files, "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit"), JSON.stringify(files));
  }
  for (const path of paths) {
    const folders = configFolders([path.replaceAll("\\", "/")], "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit");
    assert.deepEqual(folders, before.folders([path], "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit"), JSON.stringify(path));
  }
});
