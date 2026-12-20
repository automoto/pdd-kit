--------------------------- MODULE ReleaseInstall ---------------------------
EXTENDS Naturals, Sequences
VARIABLES input, s                                                               \* synth: one invocation and its current state
vars == <<input, s>>                                                              \* synth: credentials are labels, never secret values

Inputs == [host : {"bash", "windows"},                                           \* synth: install.sh and install.ps1, not a source checkout
           path : {"pin", "web", "api", "missing", "preview", "invalid", "outage"}, \* synth: representative release discovery responses
           auth : {"none", "primary", "secondary", "stale"},                      \* synth: GH_TOKEN takes priority; stale triggers a public retry
           fault : {"ok", "runtime", "conflict", "unlisted", "download", "digest", "bundle",   \* synth: at most one failed operation, or none
                    "verify", "unpack", "npm", "native", "cli", "record", "swap", "command", "setup"},
           verifier : {"capable", "old", "online", "absent"},                     \* synth: bundled, old gh, or legacy release with or without login
           old : BOOLEAN, mode : {"normal", "minimal", "dry"}]                     \* synth: managed prior copy or fresh; dry runs use minimal

Initial(i) == [pc |-> "runtime", tag |-> "", events |-> <<>>, passed |-> {},       \* synth: filesystem operations other than the chosen failure succeed
               live |-> IF i.old THEN "old" ELSE "none", backup |-> FALSE,         \* synth: no concurrent writer, crash, or failed rollback
               warned |-> FALSE]                                                 \* synth: no provenance warning yet
Start(i) == input = i /\ s = Initial(i)                                            \* synth: fixed environment for the duration of a run
Init == \E i \in Inputs : Start(i)                                                 \* synth: every bounded combination
Done == s.pc \in {"ok", "error"}                                                 \* synth: terminal results
Go(p, phase) == [p EXCEPT !.pc = phase]                                          \* synth: advance one stage
Log(p, event) == [p EXCEPT !.events = Append(@, event)]                           \* synth: observed calls in order
Stop(p) == Go(p, IF p.live = "candidate" \/ p.backup THEN "rollback" ELSE "error") \* synth: restore a moved copy or discard an unready candidate
Check(p, test, phase) == IF input.fault = test THEN Stop(p)                       \* synth: each failed check stops the install
                         ELSE [p EXCEPT !.passed = @ \cup {test}, !.pc = phase]    \* synth: successful checks persist as evidence
Choose(p, name) == [p EXCEPT !.tag = name, !.pc = "selected"]                    \* src: tag="$version"
Credential == CASE input.auth = "none" -> "public"                                \* src: if [ -n "$release_token" ]; then
                [] input.auth = "secondary" -> "secondary"                         \* src: release_token="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
                [] OTHER -> "primary"                                             \* synth: both tokens or only the primary token
Metadata(p, resource) ==                                                          \* src: function Get-ReleaseMetadata([string] $Suffix) {
    LET sent == Log(p, <<resource, Credential>>)                              \* synth: one fixed api.github.com endpoint, no redirects
        denied == input.auth = "stale" \/                                        \* src: Detail 'Retrying the release lookup anonymously.'
                  (resource = "latest" /\ input.path \in {"outage", "missing"})    \* synth: only a public 404 confirms the stable release is missing
    IN IF denied /\ Credential # "public" THEN Log(sent, <<resource, "public">>) ELSE sent
Asset(p, name) == Log(p, <<name, p.tag>>)                                    \* src: local base="https://github.com/$REPO/releases/download/$tag"
SetAside(p) == [p EXCEPT !.live = "none", !.backup = input.old, !.pc = "swap"]     \* src: mv "$MANAGED_APP" "$aside/app"
Swap(p) ==                                                                       \* src: Move-Item -LiteralPath $New -Destination $ManagedApp -ErrorAction Stop
    IF input.fault = "swap" THEN Stop(p)                                         \* synth: roll back an unsuccessful move
    ELSE [p EXCEPT !.live = "candidate",                                          \* synth: Windows prepares at the destination, Bash before moving
                   !.pc = IF input.host = "windows" THEN "npm" ELSE "commit"]

Step(p) == CASE p.pc = "runtime" -> Check(p, "runtime", "preflight")              \* src: check_node
    [] p.pc = "preflight" -> Check(p, "conflict", "resolve")                     \* src: Assert-CommandPaths
    [] p.pc = "resolve" -> CASE input.path = "pin" -> Choose(p, "v0.3.0")         \* src: if [ -n "$version" ]; then
                            [] input.path = "preview" -> Go(p, "list")             \* src: if [ "$prerelease" = 0 ]; then
                            [] OTHER -> Go(Log(p, <<"web">>), "redirect")              \* src: $web = Invoke-WebRequest -UseBasicParsing -Method Head -Uri "$releases/latest" -ErrorAction Stop
    [] p.pc = "redirect" -> CASE input.path = "web" -> Choose(p, "0.3.0")         \* src: latest="${location#"$releases/tag/"}"
                             [] input.path = "invalid" -> Stop(p)                 \* src: is_release_tag "$tag" || die "$notag"
                             [] OTHER -> Go(p, "latest")                           \* synth: no usable redirect
    [] p.pc = "latest" -> LET q == Metadata(p, "latest") IN                       \* src: $response = Get-ReleaseMetadata '/latest'
                          CASE input.path = "missing" -> Go(q, "list")            \* src: 404) latest_found=0 ;;
                            [] input.path = "outage" -> Stop(q)                   \* src: latest_stable || die "$lookup"
                            [] OTHER -> Choose(q, "0.3.0")                         \* synth: successful stable metadata
    [] p.pc = "list" -> Choose(Metadata(p, "list"), "0.3.0-rc.1")                 \* synth: first published non-tool release in the example list
    [] p.pc = "selected" -> Go(p, IF input.mode = "dry" THEN "ok" ELSE "sums")    \* src: if [ "$dry_run" = 1 ]; then
    [] p.pc = "sums" -> Check(Asset(p, "sums"), "unlisted", "archive")            \* src: Get-ReleaseAsset $Tag 'SHA256SUMS' $Into
    [] p.pc = "archive" -> Check(Asset(p, "archive"), "download", "digest")       \* src: Get-ReleaseAsset $Tag $File $Into
    [] p.pc = "digest" -> Check(p, "digest", "policy")                            \* src: check_sum "$tag" "$file" "$into"
    [] p.pc = "policy" -> CASE input.verifier = "capable" -> Go(p, "bundle")     \* src: } elseif (Get-ListedSum $bundle $Into) {
                           [] input.verifier = "online" -> Go(p, "verify")        \* synth: signed in and no bundle listed
                           [] OTHER -> [p EXCEPT !.warned = TRUE, !.pc = "unpack"] \* synth: checksum only, with an explicit warning
    [] p.pc = "bundle" -> Check(Asset(p, "bundle"), "bundle", "verify")           \* src: check_sum "$tag" "$bundle" "$into"
    [] p.pc = "verify" -> Check(Asset(p, "verify"), "verify", "unpack")           \* src: local identity="https://github.com/$REPO/.github/workflows/release.yml@refs/tags/$tag"
    [] p.pc = "unpack" -> Check(p, "unpack", IF input.host = "windows" THEN "aside" ELSE "npm") \* src: tar -xzf "$STAGING/$file" -C "$STAGING" || die "Could not unpack $file."
    [] p.pc = "aside" -> SetAside(p)                                            \* synth: save an existing managed copy
    [] p.pc = "swap" -> Swap(p)                                                  \* src: if ! mv "$1" "$MANAGED_APP"; then
    [] p.pc = "npm" -> Check(Log(p, <<"npm">>), "npm", "native")                     \* src: run npm --prefix "$unpacked" ci --omit=dev --ignore-scripts --no-audit --no-fund --no-update-notifier --loglevel=error ||
    [] p.pc = "native" -> Check(Log(p, <<"native">>), "native", "cli")                \* src: run npm --prefix "$unpacked" run --loglevel=error ensure --workspace @githubnext/pdd-kit-natives ||
    [] p.pc = "cli" -> Check(Log(p, <<"cli">>), "cli", "record")                     \* src: run node "$unpacked/bin/pdd-kit.mjs" --version ||
    [] p.pc = "record" -> Check(p, "record", IF input.host = "bash" THEN "aside" ELSE "commit") \* src: record_copy "$unpacked"
    [] p.pc = "commit" -> [p EXCEPT !.live = "new", !.backup = FALSE, !.pc = "command"] \* synth: new copy accepted, old copy no longer needed
    [] p.pc = "rollback" -> [p EXCEPT !.live = IF p.backup THEN "old" ELSE "none", !.backup = FALSE, !.pc = "error"] \* src: Move-Item -LiteralPath (Join-Path $aside 'app') -Destination $ManagedApp -ErrorAction Stop
    [] p.pc = "command" -> Check(p, "command", IF input.mode = "minimal" THEN "ok" ELSE "setup") \* src: install_command "$app"
    [] p.pc = "setup" -> Check(Log(p, <<"setup">>), "setup", "ok")                    \* synth: setup failure is reported after the copy was accepted
    [] OTHER -> p                                                                \* synth: terminal stutter
Next == s' = Step(s) /\ UNCHANGED input                                          \* synth: sequential script
Spec == Init /\ [][Next]_vars /\ WF_vars(Next)                                    \* synth: every invoked operation eventually returns or fails
=============================================================================
