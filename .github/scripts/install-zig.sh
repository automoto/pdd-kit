#!/usr/bin/env bash
# zig and cargo-zigbuild for the musl builds of the native module, from PyPI, each pinned by its version and the SHA-256
# of its x86_64 Linux wheel: release.yml and test.yml run this on ubuntu-latest, and build both musl targets there.
# cargo-zigbuild finds zig as `python3 -m ziglang`. Their folder goes on GITHUB_PATH for the steps after.
set -euo pipefail
python3 -m venv "$RUNNER_TEMP/zig"
printf '%s\n' \
  'ziglang==0.15.2 --hash=sha256:806316453d1ede7174ed3fefb8e5348154629089c3bb5fe812dfd0e172fac130' \
  'cargo-zigbuild==0.23.4 --hash=sha256:0a149a2a07b9513d422efa9cc23e1add9741f08abe86845fa418eaeb4cca7931' \
  > "$RUNNER_TEMP/zig-requirements.txt"
"$RUNNER_TEMP/zig/bin/pip" install --quiet --require-hashes --no-deps --only-binary :all: -r "$RUNNER_TEMP/zig-requirements.txt"
echo "$RUNNER_TEMP/zig/bin" >> "$GITHUB_PATH"
