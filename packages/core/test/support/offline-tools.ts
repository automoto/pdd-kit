import { rm } from "node:fs/promises";
import type { TestContext } from "node:test";
import { temporary } from "./hermetic.ts";

export const verifierCurl = `--import=${new URL("../fixtures/verifier-curl.mjs", import.meta.url).href}`;

/**
 * For the rest of the test: an offline session (ATOMIC_OFFLINE=1) whose pdd-kit tools folder (PDD_KIT_TOOLS_HOME) is a
 * fresh empty one, so a test of what happens when a pinned tool isn't installed gives the same result on every machine,
 * one that has the tool built in ~/.pdd-kit/tools or a CI runner that caches it included. Both are put back after.
 */
export async function offlineWithNoTools(t: TestContext): Promise<string> {
    const tools = temporary("pdd-kit-no-tools-");
    const saved = { ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE, PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME };
    process.env.ATOMIC_OFFLINE = "1";
    process.env.PDD_KIT_TOOLS_HOME = tools;
    t.after(async () => {
        for (const [name, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        await rm(tools, { recursive: true, force: true });
    });
    return tools;
}
