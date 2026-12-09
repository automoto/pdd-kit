import { fileURLToPath } from "node:url";

/** The repository this package is in, and the folder of the skills every agent gets. */
export const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
export const skillsRoot = fileURLToPath(new URL("../../../../apps/skills/core/", import.meta.url));
