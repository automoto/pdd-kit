#!/usr/bin/env node
import { appendFileSync, readFileSync } from "node:fs";
import { envFileVariables } from "./agent-variables.mjs";
import { installedPddKit, runPddKit, windows } from "./pdd-kit.mjs";

const endsLine = (file) => {
  try {
    const text = readFileSync(file, "utf8");
    return text === "" || text.endsWith("\n");
  } catch {
    return true;
  }
};

const writeSessionEnvironment = (envFile) => {
  const installed = installedPddKit();
  if (!installed) return;
  const result = runPddKit(installed, ["tool", "env", "--shell", "sh"], { encoding: "utf8", timeout: 30_000 });
  const exports = result.status === 0 ? result.stdout.trim() : "";
  if (exports) appendFileSync(envFile, `${endsLine(envFile) ? "" : "\n"}${exports}\n`);
};

const envFile = envFileVariables.map((name) => process.env[name]).find(Boolean);
if (envFile && !windows) {
  try {
    writeSessionEnvironment(envFile);
  } catch (error) {
    process.stderr.write(`PDD Kit couldn't set this session's environment: ${error.message}\n`);
  }
}
