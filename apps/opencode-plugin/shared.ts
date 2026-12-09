import { existsSync, readdirSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

import { pldbServer, sessionEnvironment } from "@githubnext/pdd-kit-core";
import { load } from "js-yaml";

/**
 * The PDD Kit skills this plugin offers: a `skills/` folder beside it when the package ships one, else the repository's
 * `apps/skills/core` when OpenCode loads the plugin from a checkout.
 */
export function skillsDirectory(): string {
  const bundled = fileURLToPath(new URL("./skills", import.meta.url));
  return existsSync(bundled) ? bundled : fileURLToPath(new URL("../skills/core", import.meta.url));
}

/** One skill as OpenCode lists it: its frontmatter's name and description, its `SKILL.md`, and that file's text. */
export interface SkillEntry {
  name: string;
  description: string;
  path: string;
  content: string;
}

/** Every skill folder under `directory` that has a `SKILL.md` with a name and a description, in name order. */
export function readSkills(directory = skillsDirectory()): SkillEntry[] {
  const skills: SkillEntry[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name, "SKILL.md");
    if (!existsSync(path)) continue;
    const content = readFileSync(path, "utf8");
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
    const fields = frontmatter ? load(frontmatter[1]!) as Record<string, unknown> | null : null;
    if (typeof fields?.name !== "string" || typeof fields.description !== "string") continue;
    skills.push({ name: fields.name, description: fields.description.trim(), path, content });
  }
  return skills;
}

/** The `pldb` server in OpenCode's `mcp` config shape. */
export const pldbMcpConfig = { type: "remote" as const, url: pldbServer.url };

/**
 * Gives a shell PDD Kit's session environment: its folders first on `PATH` (once), so the skills' `pdd-kit tool …`
 * commands run this PDD Kit, and its variables where the shell doesn't set them already.
 */
export async function addPddKitEnvironment(cwd: string, env: Record<string, string | undefined>): Promise<void> {
  const session = await sessionEnvironment({ cwd });
  const rest = (env.PATH ?? process.env.PATH ?? "").split(delimiter).filter(entry => entry && !session.pathPrepend.includes(entry));
  env.PATH = [...session.pathPrepend, ...rest].join(delimiter);
  for (const [name, value] of Object.entries(session.env)) env[name] ??= value;
}

/** The subset of JSON Schema that `ast_grep`'s parameters use. */
interface JsonSchema {
  type?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  minItems?: number;
}

/** The zod builders that OpenCode 1's `tool.schema` exposes, as far as this conversion uses them. */
export interface ZodBuilders {
  string(): ZodLike;
  number(): ZodLike;
  boolean(): ZodLike;
  array(item: ZodLike): ZodLike;
}

/** A zod schema, as far as this conversion uses it. */
export interface ZodLike {
  describe(description: string): ZodLike;
  optional(): ZodLike;
  min?(count: number): ZodLike;
}

const supportedKeys = new Set(["type", "description", "properties", "required", "items", "minItems"]);

function zodType(schema: JsonSchema, z: ZodBuilders, where: string): ZodLike {
  const unsupported = Object.keys(schema).filter(key => !supportedKeys.has(key));
  if (unsupported.length) throw new Error(`${where}: can't convert JSON Schema keyword ${unsupported.join(", ")} to zod`);
  let type: ZodLike;
  switch (schema.type) {
    case "string": type = z.string(); break;
    case "number": type = z.number(); break;
    case "boolean": type = z.boolean(); break;
    case "array": {
      if (!schema.items) throw new Error(`${where}: an array schema needs items`);
      type = z.array(zodType(schema.items, z, `${where}[]`));
      if (schema.minItems !== undefined) type = type.min!(schema.minItems);
      break;
    }
    default: throw new Error(`${where}: can't convert JSON Schema type ${String(schema.type)} to zod`);
  }
  return schema.description ? type.describe(schema.description) : type;
}

/**
 * The zod shape OpenCode 1's `tool()` takes, built from a tool's JSON Schema, so the parameters stay the core's and
 * aren't written twice. Throws on a keyword it can't convert, so a change to the core's schema fails the tests instead
 * of silently loosening the tool.
 */
export function zodShape(schema: JsonSchema, z: ZodBuilders): Record<string, ZodLike> {
  if (schema.type !== "object" || !schema.properties) throw new Error("a tool's parameters must be a JSON Schema object with properties");
  const required = new Set(schema.required ?? []);
  return Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => {
    const type = zodType(value, z, key);
    return [key, required.has(key) ? type : type.optional()];
  }));
}
