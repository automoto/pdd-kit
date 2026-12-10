#!/bin/sh
# The check each replayed mutate run gives its mutants. It logs that it started, in which tree, for which mutant and
# which attempt (1 beside the others, 2 or more alone), with the time in milliseconds; then it waits the plan's delay
# and ends as the plan says for that attempt: exit 1 (killed), 0 (survived), 125 (unviable), 137 (an abnormal end), or
# it sleeps past the run's --timeout (slow). The unmutated check (no PDD_KIT_MUTANT) marks the run ready, which tells the
# replay that pdd-kit now handles SIGINT as a cancel, and passes at once.
id=${PDD_KIT_MUTANT:-}
dir=$TRACE_DIR
[ -n "$id" ] || { : > "$dir/ready"; exit 0; }
key=$(printf '%s' "$id" | tr -c 'A-Za-z0-9' '_')
if mkdir "$dir/attempt-1-$key" 2>/dev/null; then attempt=1
elif mkdir "$dir/attempt-2-$key" 2>/dev/null; then attempt=2
else attempt=3; fi
printf '%s start %s %s %s\n' "$(date +%s%3N)" "$(basename "$PWD")" "$id" "$attempt" >> "$dir/log"
set -- $(awk -v id="$id" '$1 == id' "$dir/plan")
if [ "$attempt" = 1 ]; then behavior=$2; else behavior=$3; fi
sleep "$4"
case $behavior in
  killed) exit 1 ;;
  survived) exit 0 ;;
  unviable) exit 125 ;;
  error) exit 137 ;;
  *) exec sleep 30 ;;
esac
