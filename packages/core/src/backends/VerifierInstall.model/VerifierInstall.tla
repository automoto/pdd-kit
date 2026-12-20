---------------------------- MODULE VerifierInstall ----------------------------
EXTENDS Naturals, Sequences

\* synth: One relocatable verifier at a portable tool name and version. InstallLock covers the lock's internals.
\* synth: A peer can win before the locked recheck. No external writes to the private stage or the tool directory.
\* synth: A file identity stands for its trusted SHA-256 and bytes. One curl invocation includes its HTTPS redirects and retries.
\* synth: Inputs name the first failing operation. Later faults cannot affect this run. Stage cleanup may leave private files.
CONSTANT MaxParts
VARIABLES input, pc, dir, history
vars == <<input, pc, dir, history>>

\* synth: The same version can have native, explicitly aliased or platform-independent files. In tokens mode the online caller has GitHub tokens.
Scenario(row, count, cache, mode, fault, at) ==
    [row |-> row, count |-> count, cache |-> cache, mode |-> mode, fault |-> fault, at |-> at]
Rows == {"native", "alias", "portable"}
Failures == {"noCurl", "denied", "noFile", "failed", "digest", "unpack"}
Outcomes == {"ok", "peer", "lock", "mkdir", "metadata", "readiness", "lockCheck", "mark", "rename", "cleanup"}
Worlds ==
    {Scenario(r, n, c, m, "ok", 0) : r \in Rows, n \in 1..MaxParts, c \in {"empty", "stale", "local", "cached"}, m \in {"offline", "online", "tokens"}}
    \cup {Scenario(r, 2, "empty", "online", "ok", 0) : r \in {"missing", "short", "repeated", "reversed", "floor", "noSelector", "wrongRelease", "badFile"}}
    \cup {Scenario(r, n, c, "online", f, 0) : r \in Rows, n \in 1..MaxParts, c \in {"empty", "stale"}, f \in Outcomes}
    \cup UNION {{Scenario(r, n, c, "online", f, i) : r \in Rows, c \in {"empty", "stale"}, f \in Failures, i \in 1..n} : n \in 1..MaxParts}

\* synth: An unnumbered singleton normalizes to part 1 of 1. The last part can require a newer glibc.
Pin(i) == [tool |-> "verifier", version |-> "pin", platform |-> IF input.row = "portable" THEN "any" ELSE "here",
           build |-> input.row, part |-> i, parts |-> input.count, fits |-> input.row # "floor" \/ i < input.count]
Catalog ==
    <<[Pin(1) EXCEPT !.tool = "other"], [Pin(1) EXCEPT !.version = "other"], [Pin(1) EXCEPT !.platform = "other"]>>
    \o CASE input.row = "missing" -> <<>>
         [] input.row = "short" -> <<Pin(1)>>
         [] input.row = "repeated" -> <<Pin(1), Pin(1)>>
         [] input.row = "reversed" -> <<Pin(2), Pin(1)>>
         [] OTHER -> [i \in 1..input.count |-> Pin(i)]
\* src:   return selectVerifierPins(pins, tool, version, platform, platforms);
Matches(p) == p.tool = "verifier" /\ p.version = "pin" /\ p.platform \in {"here", "any"}
Parts == SelectSeq(Catalog, Matches)
\* src:   const route = archiveRoute(source === "github", toolsRelease);
\* src:   if (!release || !isToolsTag(release[1]!)) return undefined;
Route(p) ==
    LET github == input.row # "noSelector"
        toolsRelease == input.row # "wrongRelease"
        canonical == input.row # "badFile" \/ p.part < p.parts
    IN IF github /\ toolsRelease /\ canonical THEN "pinned" ELSE "invalid"
\* src:     if (!completeVerifierParts(parts)) {
\* src:   if (!parts.length || parts.some(part => !artifactSource(table.base + part.file, table.source))) {
\* src:     if (!glibcAllows(host !== undefined, host ?? "", floors)) {
Selectable == Len(Parts) > 0 /\ \A i \in DOMAIN Parts :
    /\ Parts[i].part = i /\ Parts[i].parts = Len(Parts)
    /\ Route(Parts[i]) = "pinned" /\ Parts[i].fits
\* synth: The URL identifies the GitHub repository, release, tool, version, build and part.
File(p) == <<"github.com/githubnext/pdd-kit", "release", p.tool, p.version, p.build, p.part>>

\* synth: The visible directory and the completed operations of this call, including private stage writes.
Folder(kind, files) == [kind |-> kind, files |-> files]
Start(w) ==
    /\ input = w
    /\ pc = "probe"
    /\ dir = Folder(w.cache, <<>>)
    /\ history = [preflight |-> FALSE, attempts |-> <<>>, sent |-> <<>>, replies |-> <<>>,
                   digests |-> <<>>, staged |-> <<>>, checks |-> {}]
Init == \E w \in Worlds : Start(w)
Done == pc \in {"returned", "stopped"}
Go(next) == pc' = next /\ UNCHANGED <<dir, history>>
Record(next, h) == pc' = next /\ history' = h /\ UNCHANGED dir
Pass(check, next) == IF input.fault = check THEN Go("stopped") ELSE Record(next, [history EXCEPT !.checks = @ \cup {check}])

\* src:   const action = installAction(await usable(tool, dir, signal), sessionOffline(process.env));
\* src:   const unpack = table === undefined ? [] : artifactInstall(tool, table);
\* src:   if (action === "offline") {
Preflight ==
    \/ pc = "probe" /\ Go(IF dir.kind \in {"local", "cached"} THEN "returned" ELSE "select")
    \/ pc = "select" /\ Record(IF Selectable /\ input.mode # "offline" THEN "lock" ELSE "stopped", [history EXCEPT !.preflight = TRUE])

\* src:     const taken = await takeInstallLock(tool, signal, () => usable(tool, dir, signal));
\* src:     if (await usable(tool, dir, signal)) {
\* src:     let fresh = (await mkdir(target, { recursive: true })) !== undefined;
Prepare ==
    \/ /\ pc = "lock" /\ pc' = IF input.fault = "lock" THEN "stopped" ELSE "recheck"
       /\ dir' = IF input.fault = "peer" THEN Folder("cached", <<>>) ELSE dir
       /\ UNCHANGED history
    \/ pc = "recheck" /\ Go(IF dir.kind = "cached" THEN "returned" ELSE "mkdir")
    \/ pc = "mkdir" /\ Go(IF input.fault = "mkdir" THEN "stopped" ELSE "attempt")

\* src:     for (const [index, command] of [...unpack, ...tool.install(target)].entries()) {
\* src: 	const requested = route === "independent" || access.verifierRequest(route, curlProgram !== undefined);
Part == Len(history.staged) + 1
Fault == IF input.at = Part THEN input.fault ELSE "ok"
Attempt == pc = "attempt" /\ Record(IF Fault = "noCurl" THEN "stopped" ELSE "send",
                                    [history EXCEPT !.attempts = Append(@, history.staged)])
\* src: 	const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GH|GITHUB)_TOKEN$/i.test(key)));
\* src: 	const curl = programs.spawnProgramSync(programs.programAt(curlProgram), [
Send == pc = "send" /\ Record("waiting", [history EXCEPT !.sent = Append(@, File(Parts[Part]))])
\* src: 	if (access.verifierTransfer(requested, curl.error === undefined && existsSync(zip), curl.status === 0)) return true;
Receive ==
    /\ pc = "waiting"
    /\ LET written == Fault \notin {"noFile", "failed"}
           exitZero == Fault \notin {"denied", "failed"}
           reply == IF Fault \in {"denied", "noFile", "failed"} THEN Fault ELSE "downloaded"
       IN Record(IF written /\ exitZero THEN "hash" ELSE "stopped", [history EXCEPT !.replies = Append(@, reply)])
\* src: 	const action = access.archiveAction(downloaded, unpacks(found, sha256));
Hash ==
    /\ pc = "hash"
    /\ LET found == IF Fault = "digest" THEN <<"other">> ELSE history.sent[Part]
       IN Record(IF found = File(Parts[Part]) THEN "unpack" ELSE "stopped", [history EXCEPT !.digests = Append(@, found)])
\* src: 			await unzip(zip, unpacked);
\* synth: Extract and merge into private staging. A failed command can leave partial files there but completes no part.
Unpack ==
    /\ pc = "unpack"
    /\ IF Fault = "unpack" THEN Go("stopped")
       ELSE Record(IF Part = Len(Parts) THEN "metadata" ELSE "attempt", [history EXCEPT !.staged = Append(@, history.digests[Part])])

\* src:       return await verifierBuild(dir, tool, version) && installed(dir, signal);
\* src:     lock.check();
\* src:     if (owned) await writeFile(mark, markLine(tool.tool, tool.version, randomUUID()));
Check ==
    \/ pc = "metadata" /\ Pass("metadata", "readiness")
    \/ pc = "readiness" /\ Pass("readiness", "lockCheck")
    \/ pc = "lockCheck" /\ Pass("lockCheck", "mark")
    \/ pc = "mark" /\ Pass("mark", "move")

\* src:   const moved = await rename(target, dir).then(() => true, () => false);
\* src:   await replaceFile(dir, stale, signal).catch((error: NodeJS.ErrnoException) => {
\* src:     await replaceFile(target, dir, signal).catch(async (error: unknown) => {
\* src:     await lock?.release();
Publish == dir' = Folder("fresh", history.staged) /\ pc' = "release" /\ UNCHANGED history
Move ==
    \/ pc = "move" /\ IF dir.kind = "stale" \/ input.fault = "rename" THEN Go("aside") ELSE Publish
    \/ pc = "aside" /\ dir' = Folder("empty", <<>>) /\ pc' = "retry" /\ UNCHANGED history
    \/ pc = "retry" /\ IF input.fault = "rename" THEN Go("stopped") ELSE Publish
    \/ pc = "release" /\ Go(IF input.fault = "cleanup" THEN "stopped" ELSE "returned")

\* synth: Each pending operation eventually returns, fails or times out. No fairness assumption about transfer success.
Next == UNCHANGED input /\ (Preflight \/ Prepare \/ Attempt \/ Send \/ Receive \/ Hash \/ Unpack \/ Check \/ Move \/ (Done /\ UNCHANGED vars))
Spec == Init /\ [][Next]_vars /\ WF_vars(Next)
=============================================================================
