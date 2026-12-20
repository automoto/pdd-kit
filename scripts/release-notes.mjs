#!/usr/bin/env node
import { join } from "node:path";

import { isPrerelease, isReleaseTag } from "../packages/core/src/release-rules.ts";
import { compareVersions } from "../packages/core/src/update-check.ts";
import { buildReleaseNotes, changelogDirectories, readChangelogFile } from "./build-release-notes.ts";

const [tag = "", flag] = process.argv.slice(2);
const prerelease = isPrerelease(tag);
if (!isReleaseTag(tag) || flag !== String(prerelease)) {
  console.error("Usage: node scripts/release-notes.mjs <tag> <prerelease>, such as 0.0.1 false or 0.2.0-rc.1 true.");
  process.exit(2);
}

const root = join(import.meta.dirname, "..");
const changelogs = changelogDirectories(root).map(directory => readChangelogFile(join(root, directory, "CHANGELOG.md")) ?? "");
const repo = "https://github.com/githubnext/pdd-kit";
const headings = changelogs[0].matchAll(/^## \[([^\]\r\n]+)\](?: - \d{4}-\d{2}-\d{2})?[ \t]*$/gm);
const previous = headings.map(([, version]) => version)
  .find(version => isReleaseTag(version) && (prerelease || !isPrerelease(version)) && compareVersions(version, tag) === -1);
const history = previous
  ? `**Full Changelog**: ${repo}/compare/${previous}...${tag}`
  : `[View commits through ${tag}](${repo}/commits/${tag}/)`;
const changes = buildReleaseNotes(tag, changelogs);
process.stdout.write(`## What's Changed\n\n${[changes, history].filter(Boolean).join("\n\n")}\n`);
