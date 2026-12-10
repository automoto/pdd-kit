#!/usr/bin/env node
import { dotnetRuntimePin, palcsFStar, palcsPackages, palcsPin, palcsSdkPin } from "../../../packages/core/src/backends/pulse-csharp/setup.ts";

process.stdout.write(`${JSON.stringify({ palcsPin, palcsFStar, palcsSdkPin, dotnetRuntimePin, palcsPackages })}\n`);
