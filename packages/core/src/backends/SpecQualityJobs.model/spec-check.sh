#!/bin/sh
# The SpecQualityJobs spec's check, for spec and model mutation testing and for reviewers. It exits 0 only when all of
# these hold:
# - TLC passes every configuration in packages/core/src/backends/SpecQualityJobs.model, each with the module of its name, as CI runs them;
# - with Fixed = FALSE, the run before a worker or a rerun stopped at the caller's cancel and before its last look,
#   TLC gives a counterexample for StartsOnceWithinLimits, for CancelledRunWritesNoReport and for the SPOTs
#   SpotCancelBetweenChecksFails and SpotCancelBeforeRerunFails;
# - TLC gives a counterexample for every refuted SPOT in SpecQualityJobsSpots.tla, under the constants of the Spots
#   configuration its second word names (RefutedFull* under SpecQualityJobsSpotsFull.cfg);
# - TLC gives a counterexample for every RefutedSpec* property of SpecQualityJobsBad.tla, a broken behavior that one
#   property of SpecQualityJobsSpec must reject, under the Spots configuration its third word names, and every property
#   accepts the good behaviors there (SpotSpecAcceptsGood, under the Full and Iterating configurations).
# Needs java on PATH. Runs pdd-kit's own TLC wrapper, which installs the pinned TLA+ tools. At most SPEC_CHECK_PARALLEL
# TLC runs (a whole number from 1 to 16, default 2) go at once, each on one worker with a 2 GB heap and its own Java temporary folder, where TLC
# unpacks its standard modules.
set -u
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../../../.." && pwd)
limit=${SPEC_CHECK_PARALLEL:-2}
case "$limit" in
  1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16) ;;
  *) echo "SPEC_CHECK_PARALLEL must be a whole number from 1 to 16, not '$limit': nothing ran" >&2; exit 2 ;;
esac
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
cp "$here"/*.tla "$here"/*.cfg "$work"/
run() {
  expected=$1 cfg=$2 spec=$3 name=$4
  mkdir -p "$work/tmp-$name"
  verdict=$(JAVA_TOOL_OPTIONS="-Xmx2g -Djava.io.tmpdir=$work/tmp-$name" node "$root/bin/pdd-kit.mjs" tool tla tlc --config "$cfg" "$work/$spec" -workers 1 2>&1 | head -n 1 | cut -d: -f1)
  if [ "$verdict" = "$expected" ]; then echo "ok $name: $verdict" > "$work/result-$name"
  else echo "FAIL $name: expected $expected, got $verdict" > "$work/result-$name"; fi
}
running=0
throttle() {
  running=$((running + 1))
  if [ "$running" -ge "$limit" ]; then wait; running=0; fi
}
: > "$work/expected"
for cfg in "$here"/*.cfg; do
  base=$(basename "$cfg" .cfg)
  echo "$base" >> "$work/expected"
  run PASS "$work/$base.cfg" "$base.tla" "$base" &
  throttle
done
for name in StartsOnceWithinLimits CancelledRunWritesNoReport SpotCancelBetweenChecksFails SpotCancelBeforeRerunFails; do
  echo "BeforeFix$name" >> "$work/expected"
  case "$name" in Spot*) from=SpecQualityJobsSpotsFull spec=SpecQualityJobsSpots.tla ;; *) from=MCSpecQualityJobsFull spec=MCSpecQualityJobs.tla ;; esac
  { sed -n '/^CONSTANTS/,/^SPECIFICATION/p' "$here/$from.cfg" | sed 's/Fixed = TRUE/Fixed = FALSE/'; printf 'PROPERTY %s\nCHECK_DEADLOCK FALSE\n' "$name"; } > "$work/BeforeFix$name.cfg"
  run COUNTEREXAMPLE "$work/BeforeFix$name.cfg" "$spec" "BeforeFix$name" &
  throttle
done
for name in $(grep -o '^Refuted[A-Za-z]*' "$here/SpecQualityJobsSpots.tla"); do
  group=$(echo "$name" | sed 's/^Refuted\(Full\|Iterating\|One\).*/\1/')
  echo "$name" >> "$work/expected"
  { sed -n '/^CONSTANTS/,/^SPECIFICATION/p' "$here/SpecQualityJobsSpots$group.cfg"; printf 'PROPERTY %s\nCHECK_DEADLOCK FALSE\n' "$name"; } > "$work/$name.cfg"
  run COUNTEREXAMPLE "$work/$name.cfg" SpecQualityJobsSpots.tla "$name" &
  throttle
done
for name in $(grep -o '^RefutedSpec[A-Za-z]*' "$here/SpecQualityJobsBad.tla") SpotSpecAcceptsGoodFull SpotSpecAcceptsGoodIterating; do
  echo "$name" >> "$work/expected"
  case "$name" in
    SpotSpecAcceptsGood*) group=${name#SpotSpecAcceptsGood} property=SpotSpecAcceptsGood expected=PASS ;;
    *) group=$(echo "$name" | sed 's/^RefutedSpec\(Full\|Iterating\|One\).*/\1/') property=$name expected=COUNTEREXAMPLE ;;
  esac
  { sed -n '/^CONSTANTS/,/^SPECIFICATION/p' "$here/SpecQualityJobsSpots$group.cfg" | grep -v '^SPECIFICATION'; printf 'SPECIFICATION BadSpec\nPROPERTY %s\nCHECK_DEADLOCK FALSE\n' "$property"; } > "$work/$name.cfg"
  run "$expected" "$work/$name.cfg" SpecQualityJobsBad.tla "$name" &
  throttle
done
wait
status=0
while read -r name; do
  if [ -f "$work/result-$name" ]; then cat "$work/result-$name"; else echo "FAIL $name: no result"; fi
  grep -q '^ok' "$work/result-$name" 2>/dev/null || status=1
done < "$work/expected"
exit "$status"
