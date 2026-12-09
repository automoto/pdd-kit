/**
 * Imported first by every test file of this package. A test session is offline (ATOMIC_OFFLINE=1), so nothing pdd-kit
 * runs downloads a pinned tool or a Verus release; its home, XDG folders and tools folder are fresh temporary ones,
 * never the person's, with rustup still finding the toolchains already installed (RUSTUP_HOME); and a request through
 * the global fetch to anything but loopback is refused, failing the test file even when the code under test swallowed
 * the refusal. A test that needs one of these passes its own environment.
 */
import { mkdirSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

process.env.RUSTUP_HOME ||= join(homedir(), ".rustup");
const home = mkdtempSync(join(tmpdir(), "pdd-kit-test-home-"));
const folders = {
  HOME: home, USERPROFILE: home,
  XDG_CONFIG_HOME: join(home, ".config"), XDG_DATA_HOME: join(home, ".local", "share"),
  XDG_CACHE_HOME: join(home, ".cache"), XDG_STATE_HOME: join(home, ".local", "state"),
};
for (const [name, folder] of Object.entries(folders)) {
  mkdirSync(folder, { recursive: true });
  process.env[name] = folder;
}
process.env.ATOMIC_OFFLINE = "1";
process.env.PDD_KIT_TOOLS_HOME = mkdtempSync(join(tmpdir(), "pdd-kit-test-tools-"));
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
