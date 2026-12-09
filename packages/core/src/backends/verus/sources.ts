import { fixedSources, type ToolSource } from "../source.ts";
import { verusRelease, verusSource } from "./release.ts";

/** Verus's own source at the release pdd-kit installs: the release bundle carries vstd's build, not its tests or its Rust front end. */
export const verusToolSource: ToolSource = {
  name: "verus",
  title: "Verus",
  repository: verusSource,
  version: verusRelease.version,
  commit: verusRelease.commit,
  places: [
    { path: "source/rust_verify_test/tests", holds: "one test file per feature (async_functions.rs, closures.rs, traits.rs and the rest): each case Verus accepts or rejects, with its exact error" },
    { path: "source/rust_verify/src", holds: "how Verus reads Rust, and where it refuses a Rust feature it can't verify" },
    { path: "source/vir/src", holds: "Verus's own representation of the code, where it refuses what it can't check" },
    { path: "source/vstd", holds: "vstd: the specifications Verus gives the standard library, futures (future.rs) and strings" },
    { path: "examples", holds: "verified programs" },
    { path: "source/docs", holds: "the guide's text at this version, a reference that the tests and the code outrank" },
  ],
  refusals: "git grep -n -E 'unsupported_err!|err_span\\(' -- source/rust_verify/src source/vir/src",
};

export const verusSources = fixedSources([verusToolSource]);
