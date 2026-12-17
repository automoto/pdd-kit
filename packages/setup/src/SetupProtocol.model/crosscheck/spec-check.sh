#!/bin/sh
# The SetupProtocol spec's check, for spec and model mutation testing and for reviewers. It exits 0 only when all of
# these hold:
# - TLC passes every configuration in packages/setup/src/SetupProtocol.model;
# - with Fixed = FALSE, the protocol before setup saved its record around each command, TLC gives a counterexample for
#   BeforeFixSetupFinishes and for BeforeFixUninstallFinishes (MCSetupProtocol.tla);
# - TLC gives a counterexample for every refuted SPOT in SetupProtocolSpots.tla: Refuted*, claims about the stories, and
#   RefutedSpec*, broken protocols' behaviors that SetupProtocolSpec must reject;
# - every property of SetupProtocolSpec accepts the good behaviors (SpotSpecAcceptsGood).
# Needs java on PATH. Runs pdd-kit's own TLC wrapper, which installs the pinned TLA+ tools. At most 8 TLC runs go at
# once, each with a 2 GB heap and its own Java temporary folder, where TLC unpacks its standard modules.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$here/../../../.." && pwd)
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
cp "$here"/*.tla "$work"/
run() {
  expected=$1 cfg=$2 spec=$3 name=$4
  mkdir -p "$work/tmp-$name"
  verdict=$(JAVA_TOOL_OPTIONS="-Xmx2g -Djava.io.tmpdir=$work/tmp-$name" node "$root/bin/pdd-kit.mjs" tool tla tlc --config "$cfg" "$work/$spec" -workers 2 2>&1 | head -n 1 | cut -d: -f1)
  if [ "$verdict" = "$expected" ]; then echo "ok $name: $verdict" > "$work/result-$name"
  else echo "FAIL $name: expected $expected, got $verdict" > "$work/result-$name"; fi
}
running=0
throttle() {
  running=$((running + 1))
  if [ "$running" -ge 8 ]; then wait; running=0; fi
}
: > "$work/expected"
for cfg in "$here"/*.cfg; do
  base=$(basename "$cfg" .cfg)
  echo "$base" >> "$work/expected"
  cp "$cfg" "$work/"
  run PASS "$work/$base.cfg" "$base.tla" "$base" &
  throttle
done
for name in BeforeFixSetupFinishes BeforeFixUninstallFinishes; do
  echo "$name" >> "$work/expected"
  printf 'CONSTANTS\n    MaxKills = 2\n    Fixed = FALSE\nSPECIFICATION Spec\nINVARIANT %s\nCHECK_DEADLOCK FALSE\n' "$name" > "$work/$name.cfg"
  run COUNTEREXAMPLE "$work/$name.cfg" MCSetupProtocol.tla "$name" &
  throttle
done
constants='CONSTANTS
    MaxKills = 2
    Fixed = TRUE'
for name in $(grep -o '^Refuted[A-Za-z]*' "$here/SetupProtocolSpots.tla") SpotSpecAcceptsGood; do
  echo "$name" >> "$work/expected"
  case "$name" in
    RefutedSpec*) printf '%s\nSPECIFICATION BadSpec\nPROPERTY %s\nCHECK_DEADLOCK FALSE\n' "$constants" "$name" > "$work/$name.cfg"; expected=COUNTEREXAMPLE ;;
    SpotSpecAcceptsGood) printf '%s\nSPECIFICATION BadSpec\nPROPERTY %s\nCHECK_DEADLOCK FALSE\n' "$constants" "$name" > "$work/$name.cfg"; expected=PASS ;;
    *) printf '%s\nSPECIFICATION SpotsSpec\nINVARIANT %s\nCHECK_DEADLOCK FALSE\n' "$constants" "$name" > "$work/$name.cfg"; expected=COUNTEREXAMPLE ;;
  esac
  run "$expected" "$work/$name.cfg" SetupProtocolSpots.tla "$name" &
  throttle
done
wait
status=0
while read -r name; do
  if [ -f "$work/result-$name" ]; then cat "$work/result-$name"; else echo "FAIL $name: no result"; fi
  grep -q '^ok' "$work/result-$name" 2>/dev/null || status=1
done < "$work/expected"
exit "$status"
