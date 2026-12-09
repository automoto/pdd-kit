/**
 * A `lake build` that fails when it prints a `declaration uses sorry` warning, as a shell snippet. A plain build exits 0 with
 * a `sorry` in a proof, and `lake build --wfail` fails on every warning a dependency logs as well (a path dependency's
 * deprecation warning fails a build whose own modules are clean), so the snippet reads the output itself. Lake replays the
 * warnings of modules it doesn't rebuild, so a `sorry` shows on every run, not only the one that built it. `build` is the
 * build command, such as `"$LAKE" build` after `pinnedLeanLines`, which sets LAKE to the pinned toolchain's own lake.
 */
export const lakeBuildWithoutSorry = (build: string) => [
  `out="$(${build} 2>&1)" && status=0 || status=$?`,
  'printf "%s\\n" "$out"',
  '[ "$status" -eq 0 ] || exit "$status"',
  'if printf "%s\\n" "$out" | grep -Eq "declaration uses .?sorry"; then echo "a declaration uses sorry" >&2; exit 1; fi',
].join("\n");
