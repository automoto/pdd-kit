import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Where pdd-kit keeps the backends' tools it installs, one folder per tool and version, shared by every project and run
 * on the machine: PDD_KIT_TOOLS_HOME, else ~/.pdd-kit/tools. It imports only Node's own modules, since the committed
 * trust gate finds the pinned lsc there too.
 */
export const toolsHome = (env: NodeJS.ProcessEnv = process.env) => env.PDD_KIT_TOOLS_HOME?.trim() || join(homedir(), ".pdd-kit", "tools");
