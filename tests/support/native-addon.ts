import { BUILD_COMMAND, bindingLoads } from "@githubnext/pdd-kit-natives/binding";

/**
 * Why a test that needs the native module skips, or false when it runs: it skips only off CI, when `loads` says this
 * checkout has no module this host loads (`npm run build:native` makes one). CI builds the module in a step of its own,
 * so there a missing module fails the test.
 */
export function nativeAddonSkip(env: NodeJS.ProcessEnv, loads: () => boolean): string | false {
  const ci = !["", "0", "false"].includes((env.CI ?? "").toLowerCase());
  return ci || loads() ? false : `the native module isn't built: run \`${BUILD_COMMAND}\``;
}

/** `{ skip: needsNativeAddon }` on a test that needs the native module: the reason it skips here, or false when it runs. */
export const needsNativeAddon = nativeAddonSkip(process.env, () => bindingLoads());
