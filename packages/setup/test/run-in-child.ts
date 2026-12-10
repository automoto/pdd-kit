// Runs `pdd-kit setup` or `pdd-kit uninstall` on a test's world in a process of its own, so a fake agent can kill it
// partway, as a person closing the terminal or a crash would: `node run-in-child.ts setup|uninstall [args…]`, with the
// world's environment as JSON in PDD_KIT_TEST_ENV.
import { runSetup, runUninstall } from "../src/index.ts";

const [command, ...args] = process.argv.slice(2);
const env = JSON.parse(process.env.PDD_KIT_TEST_ENV ?? "{}") as NodeJS.ProcessEnv;
const io = { out: (text: string) => process.stdout.write(text), err: (text: string) => process.stderr.write(text) };
process.exitCode = command === "setup" ? await runSetup(args, io, env, "linux") : await runUninstall(args, io, env, "linux");
