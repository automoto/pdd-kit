import { execProgram, notOnPath, resolveProgram } from "../program-launch.ts";
import { readGitRoot } from "../readers/git-root.ts";

/** git's output for `args`, run by the path PATH's absolute folders give it; rejects when git fails or there is none. */
export const git = (args: readonly string[], options: { signal: AbortSignal; maxBuffer?: number }) => new Promise<string>((done, fail) => {
  const program = resolveProgram("git");
  if (program === undefined) fail(new Error(notOnPath("git")));
  else execProgram(program, args, { ...options, env: { ...process.env, LC_ALL: "C" } }, (error, stdout) => error ? fail(error) : done(stdout));
});

/** The root of the git repository a folder is in, or nothing when it is in none. */
export async function repositoryRoot(dir: string, signal: AbortSignal = new AbortController().signal): Promise<string | undefined> {
  try {
    const stdout = await git(["-C", dir, "rev-parse", "--show-toplevel"], { signal });
    return readGitRoot(stdout);
  } catch (error) {
    if (signal.aborted) throw error;
    return undefined;
  }
}
