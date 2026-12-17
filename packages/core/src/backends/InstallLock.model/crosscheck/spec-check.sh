#!/bin/sh
# The InstallLock spec's check, for spec mutation testing and for reviewers: TLC passes every configuration in
# packages/core/src/backends/InstallLock.model, and gives a counterexample for every refuted claim in InstallLockSpots.tla, on POSIX and on
# Windows: Refuted* are stories the model must allow; RefutedNoDrain* are the guarantees, which the lock without its
# drains breaks; RefutedNoKillOnClose* is OneInstallWrites on Windows when a job's processes may still write after its
# last handle closed. Exits 0 only when all hold. Needs java on PATH and the network for the first TLC run: TLC runs
# through pdd-kit's own wrapper, which installs the pinned TLA+ tools into this check's own scratch home, never the
# caller's. At most 8 TLC runs go at once, each with a 2 GB heap and its own Java temporary folder.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$here/../../../../.." && pwd)
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/home" "$work/tools" "$work/config" "$work/cache"
HOME="$work/home" PDD_KIT_TOOLS_HOME="$work/tools" XDG_CONFIG_HOME="$work/config" XDG_CACHE_HOME="$work/cache"
export HOME PDD_KIT_TOOLS_HOME XDG_CONFIG_HOME XDG_CACHE_HOME
cp "$here"/*.tla "$work"/
# run <invariant or PASS> <cfg> <spec> <name>: ok when TLC's wrapper exits 0 and the first line it prints is PASS, or,
# for an invariant, exits 1 (the wrapper's exit for a counterexample; 0 before it had one) and the first line is the
# counterexample to that invariant. What it prints on stderr goes to its own file.
run() {
  want=$1 cfg=$2 spec=$3 name=$4
  mkdir -p "$work/tmp-$name"
  out=$(JAVA_TOOL_OPTIONS="-Xmx2g -Djava.io.tmpdir=$work/tmp-$name" node "$root/bin/pdd-kit.mjs" tool tla tlc --config "$cfg" "$work/$spec" -workers 2 2>"$work/err-$name")
  code=$?
  first=$(printf '%s\n' "$out" | head -n 1)
  ok=false
  if [ "$code" -eq 0 ] || [ "$code" -eq 1 ]; then
    case "$want" in
      PASS) if [ "$code" -eq 0 ]; then case "$first" in "PASS: "*) ok=true ;; esac; fi ;;
      *) case "$first" in "COUNTEREXAMPLE: invariant $want is violated,"*|"COUNTEREXAMPLE: invariant $want is violated by an initial state"*) ok=true ;; esac ;;
    esac
  fi
  if [ "$ok" = true ]; then echo "ok $name: $first" | cut -c1-160 > "$work/result-$name"
  else echo "FAIL $name: expected $want, got exit $code: $first" | cut -c1-300 > "$work/result-$name"; fi
}
running=0
throttle() {
  running=$((running + 1))
  if [ "$running" -ge 8 ]; then wait; running=0; fi
}
: > "$work/expected"
# The committed configurations one at a time, so the first installs the TLA+ tools before any other TLC run starts.
for cfg in "$here"/*.cfg; do
  base=$(basename "$cfg" .cfg)
  echo "$base" >> "$work/expected"
  cp "$cfg" "$work/"
  run PASS "$work/$base.cfg" "$base.tla" "$base"
done
for windows in FALSE TRUE; do
  for name in $(grep -o '^Refuted[A-Za-z]*' "$here/InstallLockSpots.tla"); do
    kill=TRUE
    case "$name" in
      RefutedNoKillOnClose*) [ "$windows" = TRUE ] || continue; kill=FALSE; spec=Spec ;;
      RefutedNoDrain*) spec=NoDrainSpec ;;
      *) spec=Spec ;;
    esac
    run_name="$name-windows-$windows"
    echo "$run_name" >> "$work/expected"
    printf 'CONSTANTS\n    Procs = {p1, p2, p3}\n    Windows = %s\n    KillOnClose = %s\nSPECIFICATION %s\nINVARIANT %s\nCHECK_DEADLOCK FALSE\n' "$windows" "$kill" "$spec" "$name" > "$work/$run_name.cfg"
    run "$name" "$work/$run_name.cfg" InstallLockSpots.tla "$run_name" &
    throttle
  done
done
wait
status=0
while read -r name; do
  if [ -f "$work/result-$name" ]; then cat "$work/result-$name"; else echo "FAIL $name: no result"; fi
  grep -q '^ok' "$work/result-$name" 2>/dev/null || status=1
done < "$work/expected"
exit "$status"
