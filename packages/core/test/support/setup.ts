/**
 * Imported first by every test file of this package. A test session is offline (ATOMIC_OFFLINE=1), so nothing pdd-kit
 * runs downloads a pinned tool or a Verus release; its tools folder is a fresh temporary one, never the person's, and
 * a real-tool test hands on the person's Elan home and tools folder (`personalHomes`); its home and XDG folders are
 * support/hermetic.ts's, the process's own. A request through the global fetch to anything but loopback is refused,
 * failing the test file even when the code under test swallowed the refusal. A test that needs one of these passes its
 * own environment.
 */
import { join, resolve } from "node:path";
import { personal, temporary } from "./hermetic.ts";

/**
 * The Elan home and pdd-kit tools folder of the person running the tests, as they were before support/hermetic.ts
 * replaced HOME and this setup the tools folder, absolute (a relative one from the folder the tests run in, as pdd-kit reads it): a real-tool
 * test, which a PDD_KIT_REAL_* variable opts into, hands them to the tools it runs.
 */
export const personalHomes = {
  elan: resolve(process.env.ELAN_HOME?.trim() || join(personal.home, ".elan")),
  tools: resolve(process.env.PDD_KIT_TOOLS_HOME?.trim() || join(personal.home, ".pdd-kit", "tools")),
};
process.env.ATOMIC_OFFLINE = "1";
process.env.PDD_KIT_TOOLS_HOME = temporary("pdd-kit-test-tools-");
process.env.VERUS_RELEASES_URL = "file:///nonexistent/pdd-kit-tests-serve-no-verus-release";

const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);
const realFetch = globalThis.fetch;
const refused: string[] = [];

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (loopback.has(url.hostname)) return realFetch(input, init);
  refused.push(`${init?.method ?? "GET"} ${url.origin}${url.pathname}`);
  throw new Error(`Unit tests must not reach the network: fetch(${url.origin}${url.pathname}). Inject a fetch instead.`);
}) as typeof fetch;

process.on("exit", () => {
  if (refused.length === 0) return;
  process.stderr.write(`Unit tests must not reach the network; refused:\n${[...new Set(refused)].map(request => `  ${request}`).join("\n")}\n`);
  process.exitCode = 1;
});
