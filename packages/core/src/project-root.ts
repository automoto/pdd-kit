/**
 * Canonical project-root selection.
 *
 * Establishes the source-search boundary from the committed layout.
 *
 * A Cargo workspace root wins inside a Git worktree, then the Git worktree
 * root, then the nearest Cargo project, then the canonical cwd.
 */

import { access, readFile, realpath } from "node:fs/promises";
import { dirname, join, matchesGlob, resolve } from "node:path";

/** Resolve the canonical project root. */
export async function resolveProjectRoot(cwd = process.cwd()): Promise<string> {
	let current: string;
	try {
		current = await realpath(resolve(cwd));
	} catch {
		current = resolve(cwd);
	}
	const start = current;
	let gitRoot: string | undefined;
	let nearestCargoRoot: string | undefined;
	let workspaceRoot: string | undefined;
	for (;;) {
		if (!gitRoot && await pathExists(join(current, ".git"))) gitRoot = current;
		if (await pathExists(join(current, "Cargo.toml"))) {
			nearestCargoRoot ??= current;
			try {
				const manifest = await readFile(join(current, "Cargo.toml"), "utf8");
				if (manifestDeclaresWorkspace(manifest) && !workspaceExcludesPath(manifest, current, nearestCargoRoot)) workspaceRoot ??= current;
			} catch {
				// An unreadable manifest is not a root-selection error.
			}
		}
		const parent = dirname(current);
		if (parent === current) break;
		current = parent;
	}
	if (workspaceRoot && (!gitRoot || isWithin(workspaceRoot, gitRoot))) return workspaceRoot;
	return gitRoot ?? nearestCargoRoot ?? start;
}


async function pathExists(path: string): Promise<boolean> {
	try { await access(path); return true; } catch { return false; }
}

// This intentionally recognizes only the Cargo workspace shapes needed for project
// selection. It is a bounded best-effort reader of committed manifest layout, not a
// replacement for Cargo's TOML and workspace resolution semantics.
function manifestDeclaresWorkspace(text: string): boolean {
	let atRoot = true;
	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#")) continue;
		if (line.startsWith("[")) {
			if (/^\[\s*(?:workspace|["']workspace["'])(?:\s*\.\s*(?:[A-Za-z0-9_-]+|["'][^"']+["']))?\s*\]\s*(?:#.*)?$/.test(line)) return true;
			atRoot = false;
			continue;
		}
		if (atRoot && /^(?:workspace|["']workspace["'])\s*(?:\.\s*(?:[A-Za-z0-9_-]+|["'][^"']+["'])\s*=|=\s*\{)/.test(line)) return true;
	}
	return false;
}

function workspaceExcludesPath(text: string, workspaceDir: string, packageDir: string): boolean {
	if (samePath(workspaceDir, packageDir)) return false;
	const relativePath = packageDir.slice(workspaceDir.length + 1).replaceAll("\\", "/");
	const uncommented = stripTomlComments(text);
	const baseSection = uncommented.match(/^\s*\[\s*(?:workspace|["']workspace["'])\s*\]\s*$([\s\S]*?)(?=^\s*\[|(?![\s\S]))/m)?.[1];
	const root = uncommented.split(/^\s*\[/m, 1)[0] ?? "";
	const inlineExclude = inlineWorkspaceArray(root, "exclude");
	const exclude = extractTomlArray(baseSection ?? "", /^\s*(?:exclude|["']exclude["'])\s*=/m)
		?? extractTomlArray(root, /^\s*(?:workspace|["']workspace["'])\s*\.\s*(?:exclude|["']exclude["'])\s*=/m)
		?? inlineExclude;
	if (!exclude) return false;
	return parseTomlQuotedStrings(exclude).some((path) => globPathMatches(path, relativePath));
}

function stripTomlComments(text: string): string {
	let result = "";
	let quote: string | undefined;
	for (let index = 0; index < text.length; index++) {
		const char = text[index]!;
		if (quote) {
			result += char;
			if (char === quote && (quote === "'" || text[index - 1] !== "\\")) quote = undefined;
			else if (quote === '"' && char === "\\" && index + 1 < text.length) result += text[++index]!;
			continue;
		}
		if (char === '"' || char === "'") { quote = char; result += char; continue; }
		if (char === "#") {
			while (index + 1 < text.length && text[index + 1] !== "\n") index++;
			continue;
		}
		result += char;
	}
	return result;
}

function extractTomlArray(text: string, assignment: RegExp): string | undefined {
	const match = assignment.exec(text);
	if (!match) return undefined;
	const open = text.indexOf("[", match.index + match[0].length);
	if (open < 0) return undefined;
	let depth = 1;
	let quote: string | undefined;
	for (let index = open + 1; index < text.length; index++) {
		const char = text[index]!;
		if (quote) {
			if (char === quote && (quote === "'" || text[index - 1] !== "\\")) quote = undefined;
			else if (quote === '"' && char === "\\") index++;
			continue;
		}
		if (char === '"' || char === "'") { quote = char; continue; }
		if (char === "[") depth++;
		else if (char === "]" && --depth === 0) return text.slice(open + 1, index);
	}
	return undefined;
}

function inlineWorkspaceArray(root: string, key: "exclude" | "members"): string | undefined {
	const assignment = /(?:^|\n)\s*(?:workspace|["']workspace["'])\s*=\s*\{/m.exec(root);
	if (!assignment) return undefined;
	const open = assignment.index + assignment[0].lastIndexOf("{");
	let braceDepth = 1;
	let bracketDepth = 0;
	let quote: string | undefined;
	let fieldStart = open + 1;
	for (let index = open + 1; index < root.length; index++) {
		const char = root[index]!;
		if (quote) {
			if (char === quote && root[index - 1] !== "\\") quote = undefined;
			continue;
		}
		if (char === '"' || char === "'") { quote = char; continue; }
		if (char === "{") braceDepth++;
		else if (char === "}") braceDepth--;
		else if (char === "[") bracketDepth++;
		else if (char === "]") bracketDepth--;
		if ((char === "," && braceDepth === 1 && bracketDepth === 0) || braceDepth === 0) {
			const field = root.slice(fieldStart, index);
			const value = extractTomlArray(field, new RegExp(`^\\s*(?:${key}|["']${key}["'])\\s*=`));
			if (value !== undefined) return value;
			fieldStart = index + 1;
			if (braceDepth === 0) break;
		}
	}
	return undefined;
}

function parseTomlQuotedStrings(text: string): string[] {
	const values: string[] = [];
	for (let index = 0; index < text.length; index++) {
		if (text[index] === "#") {
			while (index + 1 < text.length && text[index + 1] !== "\n") index++;
			continue;
		}
		const delimiter = text[index];
		if (delimiter !== '"' && delimiter !== "'") continue;
		let raw = "";
		for (index++; index < text.length; index++) {
			const char = text[index]!;
			if (char === delimiter && (delimiter === "'" || text[index - 1] !== "\\")) break;
			raw += char;
			if (delimiter === '"' && char === "\\" && index + 1 < text.length) raw += text[++index]!;
		}
		if (delimiter === '"') {
			try { values.push(JSON.parse(`"${raw}"`) as string); } catch { /* invalid TOML is ignored */ }
		} else values.push(raw);
	}
	return values;
}

function globPathMatches(pattern: string, path: string): boolean {
	const normalized = pattern.replaceAll("\\", "/");
	return matchesGlob(path, normalized) || matchesGlob(path, `${normalized.replace(/\/$/, "")}/**`);
}

function samePath(left: string, right: string): boolean {
	return process.platform === "win32"
		? resolve(left).toLowerCase() === resolve(right).toLowerCase()
		: resolve(left) === resolve(right);
}

function isWithin(path: string, parent: string): boolean {
	return path === parent || path.startsWith(`${parent}/`) || path.startsWith(`${parent}\\`);
}
