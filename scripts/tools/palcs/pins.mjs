#!/usr/bin/env node
import { palcsNightly, palcsPulseCommit } from "../../../packages/core/src/backends/pulse-csharp/nightly.ts";
import { dotnetRuntimePin, palcsPackages, palcsPin, palcsSdkPin } from "../../../packages/core/src/backends/pulse-csharp/setup.ts";

process.stdout.write(`${JSON.stringify({ palcsPin, palcsNightly, palcsPulseCommit, palcsSdkPin, dotnetRuntimePin, palcsPackages })}\n`);
