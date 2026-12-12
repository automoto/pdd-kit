#!/usr/bin/env node
import { installedPddKit, runPddKit } from "./pdd-kit.mjs";

const agent = process.argv[2];

try {
  const installed = installedPddKit();
  const result = installed && runPddKit(installed, ["tool", "progress", "hook", agent], { stdio: ["inherit", "pipe", "ignore"], timeout: 8_000 });
  if (result?.status === 0) process.stdout.write(result.stdout);
} catch {}
