--------------------------- MODULE SetupProtocol ---------------------------
(***************************************************************************)
(* `pdd-kit setup` and `pdd-kit uninstall` as runs over what they leave on *)
(* disk, translated from packages/setup/src/index.ts (runSetup),           *)
(* uninstall.ts (runUninstall), agents.ts (each agent's install and        *)
(* uninstall) and machine.ts (setup's record), one action per step that    *)
(* reads or changes the disk or runs an agent's command. Any run can be    *)
(* killed between two steps (Kill): what it held in memory is lost, and    *)
(* what it already wrote stays. Between runs the person can run the        *)
(* installer again, copy a power named pdd-kit into Kiro CLI, add a pldb   *)
(* server to Amp, or run the command a message names to remove either.     *)
(*                                                                         *)
(* Idealizations:                                                          *)
(* - Three agents stand for the ten: "q", one that keeps its own record of *)
(*   what setup added and that setup reads back (a marketplace and a       *)
(*   plugin, as Claude Code, Codex, Copilot CLI and Droid have; Atomic,    *)
(*   Pi, Gemini CLI, OpenCode and Amp's plugin link are read back the same *)
(*   way); Kiro CLI, whose power setup knows by a fingerprint in its       *)
(*   record; and Amp's pldb server, which setup knows by a flag in its     *)
(*   record and by its entry.                                              *)
(* - Agent q's commands succeed: a failure leaves its disk as a kill at    *)
(*   that step would. Kiro CLI's install and Amp's add can fail, changing  *)
(*   nothing; their removals succeed.                                      *)
(* - A fingerprint is one of FPs: "v1" and "v2", the power each version of *)
(*   PDD Kit installs, and "x", a power copied in by hand.                 *)
(* - Amp's pldb server is "none"; "pdd", the entry setup added; "same", an *)
(*   entry someone else added that is exactly the one setup adds; or       *)
(*   "custom", an entry with settings of its own or another URL.           *)
(* - The installer's copy is "ours" (recorded), "partial" (files gone, its *)
(*   record still there), "folders" (record gone, empty folders left) or   *)
(*   "none"; the proof toolchains are one folder, "ours" or "none". Which  *)
(*   files a removal keeps is left to the copy plan's and removal rules'   *)
(*   own proofs.                                                           *)
(* - Uninstall runs with --yes; whether it purges is its choice at start.  *)
(*   The checks that keep something replaced while uninstall asked, or     *)
(*   behind a link, are left out: no one changes the disk during a run,    *)
(*   and ~/.pdd-kit is a folder.                                           *)
(* - The person removes a power or a pldb server by hand only after a      *)
(*   message of setup or uninstall named it with the command that removes  *)
(*   it. A person who removes setup's own power and copies an identical    *)
(*   one in its place is out of reach of any record: Kiro CLI keeps no     *)
(*   record of where a power came from.                                    *)
(* - At most MaxKills runs are killed in a behavior.                       *)
(* - Fixed is TRUE for the protocol that saves setup's record around each  *)
(*   Kiro CLI and Amp command. FALSE gives the one before it, which saved  *)
(*   the record once, after every agent: with it, TLC finds a Kiro CLI     *)
(*   power and an Amp pldb server that a killed setup added and that no    *)
(*   later run removes or names.                                           *)
(***************************************************************************)
EXTENDS Naturals   \* synth: standard modules

CONSTANTS   \* synth: what TLC checks with
    MaxKills,   \* synth: the most runs killed in a behavior
    Fixed       \* synth: TRUE for the protocol that saves setup's record around each command, FALSE for the one before

ASSUME MaxKills \in Nat /\ Fixed \in BOOLEAN   \* synth: the constants' types

FPs == {"v1", "v2", "x"}   \* synth: the fingerprints a power can have
NoPower == [own |-> "none", fp |-> "none"]   \* synth: no power named pdd-kit
Record == [kPower : FPs \cup {"none"}, kPending : BOOLEAN, ampPldb : BOOLEAN, ampPending : BOOLEAN]   \* synth: SetupState
Empty == [kPower |-> "none", kPending |-> FALSE, ampPldb |-> FALSE, ampPending |-> FALSE]   \* src: return {};
Labels == {"none", "q", "q2", "k", "k2", "k3", "k4", "k5", "a", "a2", "a3", "a4", "w", "uw", "c", "p", "p2", "p3", "r", "t", "end"}   \* synth: where a run is
Items == {"kiro", "amp"}   \* synth: the integrations a run can leave for the person

VARIABLES
    run,       \* synth: "idle", or the command that runs: "setup" or "uninstall"
    pc,        \* synth: the step the run takes next
    purge,     \* synth: whether the uninstall that runs purges
    mem,       \* synth: setup's record as the run holds it in memory (const state = readState(machine))
    rec,       \* synth: setup's record as ~/.pdd-kit/setup.json holds it
    recFile,   \* synth: whether ~/.pdd-kit/setup.json is there
    qMarket,   \* synth: who holds agent q's marketplace named pdd-kit: "none", "ours" or "other"
    qPlugin,   \* synth: whether agent q has PDD Kit's plugin: "none" or "ours"
    power,     \* synth: Kiro CLI's power named pdd-kit: who put it there (a ghost) and its fingerprint
    pldb,      \* synth: Amp's pldb server: "none", "pdd", "same" or "custom"
    cmd,       \* synth: the pdd-kit command the installer put on PATH: "ours" or "none"
    copy,      \* synth: the installer's copy of PDD Kit in ~/.pdd-kit/app
    tools,     \* synth: the proof toolchains PDD Kit marked in ~/.pdd-kit/tools
    version,   \* synth: the version of PDD Kit the copy holds, which fixes the power setup installs
    kills,     \* synth: how many runs were killed
    ended,     \* synth: the command of the last run that ran to its end since the disk last changed otherwise, else "none"
    endedPurge,  \* synth: whether that run, an uninstall, purged
    failedRun,   \* synth: whether an agent's command failed in the run that runs
    endedFailed, \* synth: whether one failed in the last run that ran to its end
    told,        \* synth: the integrations a run named to the person with the command that removes each, since each last changed
    saying       \* synth: those the setup that runs names in the table it prints when it ends

vars == <<run, pc, purge, mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, kills, ended, endedPurge, failedRun, endedFailed, told, saying>>   \* synth: every variable

TypeOK ==   \* synth: each variable keeps to its type
    /\ run \in {"idle", "setup", "uninstall"} /\ pc \in Labels /\ purge \in BOOLEAN   \* synth: type
    /\ mem \in Record /\ rec \in Record /\ recFile \in BOOLEAN   \* synth: type
    /\ qMarket \in {"none", "ours", "other"} /\ qPlugin \in {"none", "ours"}   \* synth: type
    /\ power \in {NoPower} \cup [own : {"pdd", "other"}, fp : FPs]   \* synth: type
    /\ pldb \in {"none", "pdd", "same", "custom"} /\ cmd \in {"ours", "none"} /\ copy \in {"ours", "partial", "folders", "none"}   \* synth: type
    /\ tools \in {"ours", "none"} /\ version \in {"v1", "v2"} /\ kills \in 0..MaxKills   \* synth: type
    /\ ended \in {"none", "setup", "uninstall"} /\ endedPurge \in BOOLEAN /\ failedRun \in BOOLEAN /\ endedFailed \in BOOLEAN   \* synth: type
    /\ told \subseteq Items /\ saying \subseteq Items   \* synth: type

Init ==
    /\ run = "idle" /\ pc = "none" /\ purge = FALSE   \* synth: no run yet
    /\ mem = Empty /\ rec = Empty /\ recFile = FALSE   \* synth: no record yet: the installer just ran
    /\ qMarket \in {"none", "other"} /\ qPlugin = "none"   \* synth: agent q may hold a marketplace named pdd-kit from another source
    /\ power \in {NoPower, [own |-> "other", fp |-> "x"]}   \* synth: Kiro CLI may hold a power named pdd-kit from elsewhere
    /\ pldb \in {"none", "same", "custom"}   \* synth: Amp may hold a pldb server already
    /\ cmd = "ours" /\ copy = "ours" /\ version = "v1"   \* synth: the installer put the command and a recorded copy in place
    /\ tools \in {"ours", "none"}   \* synth: a proof toolchain may be installed
    /\ kills = 0 /\ ended = "none" /\ endedPurge = FALSE /\ failedRun = FALSE /\ endedFailed = FALSE   \* synth: nothing ran yet
    /\ told = {} /\ saying = {}   \* synth: nothing ran yet

Runnable == cmd = "ours" /\ copy = "ours"   \* synth: `pdd-kit setup` and `pdd-kit uninstall` run from the installer's copy, through the command

Step(from, to) == run # "idle" /\ pc = from /\ pc' = to   \* synth: a run takes the step at `from`, then goes to `to`
SaveNow == recFile' = TRUE /\ rec' = mem'   \* src: saveState(machine, state);
SaveIfFixed == IF Fixed THEN SaveNow ELSE UNCHANGED <<rec, recFile>>   \* synth: before the fix, nothing was saved until the run's end
UninstallSave(m) == IF recFile \/ m # Empty THEN recFile' = TRUE /\ rec' = m ELSE UNCHANGED <<rec, recFile>>   \* src: if (!present(record) && Object.keys(state).length === 0) return true;
UninstallSaveIfFixed == IF Fixed THEN UninstallSave(mem') ELSE UNCHANGED <<rec, recFile>>   \* synth: before the fix, uninstall saved only at the end of its agents

Disk == <<rec, recFile, qMarket, qPlugin, power, pldb, cmd, copy, tools, version>>   \* synth: what the disk holds
Ended == <<ended, endedPurge, endedFailed>>   \* synth: the bookkeeping of the last run that ended
Running == <<failedRun, told, saying>>   \* synth: the bookkeeping most steps leave as it is

(***************************************************************************)
(* The person's steps between runs.                                        *)
(***************************************************************************)

Starts(command) ==   \* synth: the person runs pdd-kit setup, or pdd-kit uninstall --yes
    /\ run = "idle" /\ Runnable   \* synth: the command runs from the installer's copy
    /\ run' = command /\ pc' = "q"   \* src: for (const agent of agents) {
    /\ mem' = IF recFile THEN rec ELSE Empty   \* src: const state = readState(machine);
    /\ purge' \in IF command = "uninstall" THEN BOOLEAN ELSE {purge}   \* src: const purge = values.purge === true;
    /\ ended' = "none" /\ failedRun' = FALSE   \* synth: this run hasn't ended, and nothing failed yet
    /\ UNCHANGED <<Disk, kills, endedPurge, endedFailed, told>> /\ saying' = {}   \* synth: frame

Changed == ended' = "none" /\ UNCHANGED <<run, pc, purge, mem, rec, recFile, kills, endedPurge, endedFailed, failedRun, saying>>   \* synth: the disk changed between runs

Install ==
    /\ run = "idle"   \* synth: the person runs the installer again
    /\ cmd' = "ours" /\ copy' = "ours"   \* synth: the installer puts its command and a recorded copy in place
    /\ version' \in {version, "v2"}   \* synth: of this version, or a newer one
    /\ Changed /\ UNCHANGED <<qMarket, qPlugin, power, pldb, tools, told>>   \* synth: frame

PowerByHand ==
    /\ run = "idle" /\ power = NoPower   \* synth: the person copies a power named pdd-kit into Kiro CLI
    /\ power' \in {[own |-> "other", fp |-> "x"], [own |-> "other", fp |-> version]}   \* synth: files of their own, or exactly setup's
    /\ told' = told \ {"kiro"}   \* synth: a message named the power that was there before
    /\ Changed /\ UNCHANGED <<qMarket, qPlugin, pldb, cmd, copy, tools, version>>   \* synth: frame

PldbByHand ==
    /\ run = "idle" /\ pldb = "none"   \* synth: the person adds a pldb server to Amp
    /\ pldb' \in {"same", "custom"}   \* synth: exactly the entry setup adds, or one with settings of its own
    /\ told' = told \ {"amp"}   \* synth: a message named the server that was there before
    /\ Changed /\ UNCHANGED <<qMarket, qPlugin, power, cmd, copy, tools, version>>   \* synth: frame

Kill ==
    /\ run # "idle" /\ kills < MaxKills   \* synth: a crash or a closed terminal ends the run between two steps
    /\ run' = "idle" /\ pc' = "none" /\ mem' = Empty /\ kills' = kills + 1   \* synth: what the run held in memory is gone
    /\ UNCHANGED <<purge, Disk, Ended, Running>>   \* synth: what it wrote stays

(***************************************************************************)
(* pdd-kit setup (runSetup), agent by agent in the order setup knows them. *)
(***************************************************************************)

Frame(changed) == UNCHANGED <<run, purge, kills, Ended>>   \* synth: a run's step leaves these

\* Agent q: its marketplace, then its plugin (Claude Code's install).
SetupQ ==
    /\ run = "setup"   \* synth: setup's step
    /\ \/ qMarket = "other" /\ Step("q", "k") /\ UNCHANGED qMarket   \* src: if (step === "refuse-other") {
       \/ qMarket = "none" /\ Step("q", "q2") /\ qMarket' = "ours"   \* src: if (step === "add") return marketplace.add(program, machine);
       \/ qMarket = "ours" /\ Step("q", "q2") /\ UNCHANGED qMarket   \* src: if (step === "use" && held.holder === "ours") return marketplace.refresh?.(program, held.name) ?? { name: held.name };
    /\ Frame("q") /\ UNCHANGED <<mem, rec, recFile, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

SetupQPlugin ==
    /\ run = "setup" /\ Step("q2", "k")   \* synth: setup's step
    /\ qPlugin' = "ours"   \* src: return program.change(["plugin", "install", `pdd-kit@${market.name}`, "--scope", "user"]) ? done("installed") : failed("claude plugin install failed");
    /\ Frame("q") /\ UNCHANGED <<mem, rec, recFile, qMarket, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

\* Kiro CLI: who holds the power (kiroHolder).
KiroHeld(m) ==   \* synth: setup's record after kiroHolder reads it
    IF Fixed /\ power = NoPower THEN [m EXCEPT !.kPending = FALSE, !.kPower = "none"]   \* src: delete state.kiroPending;
    ELSE m   \* synth: a power there changes nothing
KiroHolder(m) ==   \* synth: kiroHolder's answer
    IF power = NoPower THEN "none"   \* src: return "none";
    ELSE IF m.kPower = power.fp THEN "ours"   \* src: if (state.kiroPower !== undefined && state.kiroPower === folderFingerprint(folder)) return "ours";
    ELSE IF m.kPending THEN "stopped"   \* src: return state.kiroPending ? "stopped" : "other";
    ELSE "other"   \* src: return state.kiroPending ? "stopped" : "other";

SetupKiro ==
    /\ run = "setup"   \* synth: setup's step
    /\ mem' = KiroHeld(mem)   \* src: const holder = kiroHolder(machine, state);
    /\ IF KiroHolder(mem) \in {"other", "stopped"}   \* src: if (holder === "other") {
       THEN Step("k", "a") /\ saying' = saying \cup {"kiro"}   \* src: return failed("Kiro CLI already has a power named pdd-kit that setup didn't install; remove it with `kiro-cli powers uninstall pdd-kit`, then run setup again");
       ELSE Step("k", IF Fixed THEN "k2" ELSE "k3") /\ UNCHANGED saying   \* synth: on to the install
    /\ Frame("k") /\ UNCHANGED <<rec, recFile, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, failedRun, told>>   \* synth: frame

SetupKiroClaim ==
    /\ run = "setup" /\ Step("k2", "k3")   \* synth: setup's step
    /\ mem' = [mem EXCEPT !.kPending = TRUE]   \* src: state.kiroPending = true;
    /\ SaveNow   \* src: saveState(machine, state);
    /\ Frame("k") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

SetupKiroInstall ==
    /\ run = "setup"   \* synth: setup's step
    /\ \/ Step("k3", "k4") /\ power' = [own |-> "pdd", fp |-> version] /\ told' = told \ {"kiro"} /\ UNCHANGED <<failedRun, saying>>   \* src: const installed = program.change(["powers", "install", pluginRoot(machine, "kiro-cli")]);
       \/ Step("k3", IF Fixed THEN "k5" ELSE "a") /\ UNCHANGED <<power, told, saying>> /\ failedRun' = TRUE   \* src: return installed ? done("installed") : failed("kiro-cli powers install failed");
    /\ Frame("k") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, pldb, cmd, copy, tools, version>>   \* synth: frame

SetupKiroRecorded ==
    /\ run = "setup" /\ Step("k4", "a")   \* synth: setup's step, after the install succeeded
    /\ mem' = [mem EXCEPT !.kPower = power.fp, !.kPending = FALSE]   \* src: if (installed) state.kiroPower = folderFingerprint(kiroPower(machine));
    /\ SaveIfFixed   \* src: saveState(machine, state);
    /\ Frame("k") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

SetupKiroFailed ==
    /\ run = "setup" /\ Step("k5", "a")   \* synth: setup's step, after the install failed
    /\ mem' = [mem EXCEPT !.kPending = FALSE]   \* src: delete state.kiroPending;
    /\ SaveNow   \* src: saveState(machine, state);
    /\ Frame("k") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

\* Amp's pldb server: added only when Amp has none.
SetupsEntry == pldb \in {"pdd", "same"}   \* src: const isSetupPldb = (server: unknown) =>

SetupAmp ==
    /\ run = "setup"   \* synth: setup's step
    /\ IF pldb = "none"   \* src: if (server === undefined) {
       THEN /\ Step("a", "a2") /\ UNCHANGED saying   \* synth: on to `amp mcp add`
            /\ IF Fixed THEN mem' = [mem EXCEPT !.ampPldb = FALSE, !.ampPending = TRUE] /\ SaveNow   \* src: state.ampPending = true;
               ELSE UNCHANGED <<mem, rec, recFile>>   \* synth: before the fix, nothing is saved here
       ELSE IF Fixed /\ mem.ampPending /\ SetupsEntry   \* src: if (isSetupPldb(server)) return failed(`${ampStopped}, then run setup again`);
       THEN Step("a", "w") /\ saying' = saying \cup {"amp"} /\ UNCHANGED <<mem, rec, recFile>>   \* synth: the server is left for the person
       ELSE /\ Step("a", "w") /\ UNCHANGED saying   \* synth: setup leaves a pldb that was there already
            /\ IF Fixed /\ mem.ampPending   \* src: } else if (state.ampPending) {
               THEN mem' = [mem EXCEPT !.ampPending = FALSE] /\ SaveNow   \* src: delete state.ampPending;
               ELSE UNCHANGED <<mem, rec, recFile>>   \* synth: nothing to change
    /\ Frame("a") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, failedRun, told>>   \* synth: frame

SetupAmpAdd ==
    /\ run = "setup"   \* synth: setup's step
    /\ \/ Step("a2", "a3") /\ pldb' = "pdd" /\ told' = told \ {"amp"} /\ UNCHANGED <<failedRun, saying>>   \* src: const added = program.change(["mcp", "add", "pldb", pldbUrl]);
       \/ Step("a2", IF Fixed THEN "a4" ELSE "w") /\ UNCHANGED <<pldb, told, saying>> /\ failedRun' = TRUE   \* src: if (!added) return failed("amp mcp add failed");
    /\ Frame("a") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, cmd, copy, tools, version>>   \* synth: frame

SetupAmpRecorded ==
    /\ run = "setup" /\ Step("a3", "w")   \* synth: setup's step, after the add succeeded
    /\ mem' = [mem EXCEPT !.ampPldb = TRUE, !.ampPending = FALSE]   \* src: if (added) state.ampPldb = true;
    /\ SaveIfFixed   \* src: saveState(machine, state);
    /\ Frame("a") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

SetupAmpFailed ==
    /\ run = "setup" /\ Step("a4", "w")   \* synth: setup's step, after the add failed
    /\ mem' = [mem EXCEPT !.ampPending = FALSE]   \* src: delete state.ampPending;
    /\ SaveNow   \* src: saveState(machine, state);
    /\ Frame("a") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

SetupEnds ==
    /\ run = "setup" /\ pc = "w"   \* synth: setup's last step
    /\ recFile' = TRUE /\ rec' = mem   \* src: writeState(machine, state);
    /\ run' = "idle" /\ pc' = "none"   \* src: return failures ? 1 : 0;
    /\ told' = told \cup saying   \* src: io.out(`\n${table(rows)}\n`);
    /\ ended' = "setup" /\ endedFailed' = failedRun   \* synth: this run ran to its end
    /\ UNCHANGED <<purge, mem, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, kills, endedPurge, failedRun, saying>>   \* synth: frame

(***************************************************************************)
(* pdd-kit uninstall --yes (runUninstall).                                 *)
(***************************************************************************)

UninstallQ ==
    /\ run = "uninstall"   \* synth: uninstall's step
    /\ IF qMarket = "ours"   \* src: if (step === "remove" && held.holder === "ours") return removeAll(program, steps(held.name));
       THEN Step("q", "q2") /\ qPlugin' = "none"   \* src: ["plugin", "uninstall", `pdd-kit@${name}`, "--scope", "user"],
       ELSE Step("q", "k") /\ UNCHANGED qPlugin   \* src: if (step === "keep") return done(`kept ${agent.label}'s pdd-kit marketplace: it comes from another source`);
    /\ Frame("q") /\ UNCHANGED <<mem, rec, recFile, qMarket, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

UninstallQMarket ==
    /\ run = "uninstall" /\ Step("q2", "k")   \* synth: uninstall's step
    /\ qMarket' = "none"   \* src: ["plugin", "marketplace", "remove", name],
    /\ Frame("q") /\ UNCHANGED <<mem, rec, recFile, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

UninstallKiro ==
    /\ run = "uninstall"   \* synth: uninstall's step
    /\ IF KiroHolder(mem) = "ours"   \* src: case "ours":
       THEN /\ Step("k", "k3") /\ UNCHANGED told   \* synth: on to `kiro-cli powers uninstall`
            /\ IF Fixed THEN mem' = [mem EXCEPT !.kPower = "none", !.kPending = TRUE] /\ UninstallSave(mem')   \* src: state.kiroPending = true;
               ELSE UNCHANGED <<mem, rec, recFile>>   \* synth: before the fix, the record changed after the removal
       ELSE /\ Step("k", "a")   \* src: return done(`kept Kiro CLI's pdd-kit power: ${kiroStopped}`);
            /\ told' = IF KiroHolder(mem) = "stopped" THEN told \cup {"kiro"} ELSE told   \* src: case "stopped":
            /\ mem' = KiroHeld(mem) /\ UninstallSaveIfFixed   \* src: save();
    /\ Frame("k") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, failedRun, saying>>   \* synth: frame

UninstallKiroRemove ==
    /\ run = "uninstall" /\ Step("k3", "k4")   \* synth: uninstall's step
    /\ power' = NoPower /\ told' = told \ {"kiro"}   \* src: if (!program.change(["powers", "uninstall", "pdd-kit"])) return failed("kiro-cli powers uninstall failed");
    /\ Frame("k") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, pldb, cmd, copy, tools, version, failedRun, saying>>   \* synth: frame

UninstallKiroForget ==
    /\ run = "uninstall" /\ Step("k4", "a")   \* synth: uninstall's step
    /\ mem' = [mem EXCEPT !.kPower = "none", !.kPending = FALSE]   \* src: if (!machine.dryRun) delete state.kiroPending;
    /\ UninstallSaveIfFixed   \* src: save();
    /\ Frame("k") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

UninstallAmp ==
    /\ run = "uninstall"   \* synth: uninstall's step
    /\ IF mem.ampPldb /\ IF Fixed THEN SetupsEntry ELSE pldb # "none"   \* src: if (state.ampPldb && isSetupPldb(server)) {
       THEN /\ Step("a", "a2") /\ UNCHANGED told   \* synth: on to `amp mcp remove`
            /\ IF Fixed THEN mem' = [mem EXCEPT !.ampPldb = FALSE, !.ampPending = TRUE] /\ UninstallSave(mem')   \* src: state.ampPending = true;
               ELSE UNCHANGED <<mem, rec, recFile>>   \* synth: before the fix, the record changed after the removal
       ELSE IF Fixed /\ mem.ampPending /\ SetupsEntry   \* src: } else if (state.ampPending && isSetupPldb(server)) {
       THEN Step("a", "uw") /\ told' = told \cup {"amp"} /\ mem' = mem /\ UninstallSave(mem)   \* src: machine.say(`  Kept Amp's pldb server: ${ampStopped}.`);
       ELSE /\ Step("a", "uw") /\ UNCHANGED told   \* synth: nothing to remove
            /\ mem' = IF Fixed THEN [mem EXCEPT !.ampPldb = FALSE, !.ampPending = FALSE] ELSE mem   \* src: delete state.ampPldb;
            /\ UninstallSaveIfFixed   \* src: save();
    /\ Frame("a") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, failedRun, saying>>   \* synth: frame

UninstallAmpRemove ==
    /\ run = "uninstall" /\ Step("a2", "a3")   \* synth: uninstall's step
    /\ pldb' = "none" /\ told' = told \ {"amp"}   \* src: if (!program.change(["mcp", "remove", "pldb"])) return failed("amp mcp remove failed");
    /\ Frame("a") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, cmd, copy, tools, version, failedRun, saying>>   \* synth: frame

UninstallAmpForget ==
    /\ run = "uninstall" /\ Step("a3", "uw")   \* synth: uninstall's step
    /\ mem' = [mem EXCEPT !.ampPldb = FALSE, !.ampPending = FALSE]   \* src: if (!machine.dryRun) delete state.ampPending;
    /\ UninstallSaveIfFixed   \* src: save();
    /\ Frame("a") /\ UNCHANGED <<qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

UninstallSaves ==
    /\ run = "uninstall" /\ Step("uw", "c")   \* synth: uninstall's step
    /\ IF Fixed THEN UninstallSave(mem) ELSE recFile' = TRUE /\ rec' = mem   \* src: save();
    /\ Frame("w") /\ UNCHANGED <<mem, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

UninstallCommand ==
    /\ run = "uninstall" /\ Step("c", "p")   \* synth: uninstall's step
    /\ cmd' = "none"   \* src: for (const file of now.files) rmSync(file, { force: true });
    /\ Frame("c") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, copy, tools, version, Running>>   \* synth: frame

UninstallCopyFiles ==
    /\ run = "uninstall" /\ Step("p", "p2")   \* synth: uninstall's step
    /\ copy' = IF copy = "ours" THEN "partial" ELSE copy   \* src: unlinkSync(path);
    /\ Frame("p") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, tools, version, Running>>   \* synth: frame

UninstallCopyRecord ==
    /\ run = "uninstall" /\ Step("p2", "p3")   \* synth: uninstall's step
    /\ copy' = IF copy = "partial" THEN "folders" ELSE copy   \* src: rmSync(recordFile(copy), { force: true });
    /\ Frame("p") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, tools, version, Running>>   \* synth: frame

UninstallCopyFolders ==
    /\ run = "uninstall" /\ Step("p3", IF purge THEN "r" ELSE "end")   \* synth: uninstall's step
    /\ copy' = IF copy = "folders" THEN "none" ELSE copy   \* src: removeEmptyFolders(copy);
    /\ Frame("p") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, tools, version, Running>>   \* synth: frame

UninstallPurgeRecord ==
    /\ run = "uninstall" /\ Step("r", "t")   \* synth: uninstall's step, with --purge
    /\ recFile' = FALSE /\ rec' = Empty   \* src: if (listed(path)) rmSync(path, { recursive: true, force: true });
    /\ Frame("r") /\ UNCHANGED <<mem, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, Running>>   \* synth: frame

UninstallPurgeTools ==
    /\ run = "uninstall" /\ Step("t", "end")   \* synth: uninstall's step, with --purge
    /\ tools' = "none"   \* src: if (listed(path)) rmSync(path, { recursive: true, force: true });
    /\ Frame("t") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, copy, version, Running>>   \* synth: frame

UninstallEnds ==
    /\ run = "uninstall" /\ pc = "end"   \* synth: uninstall's last step
    /\ run' = "idle" /\ pc' = "none"   \* src: return 0;
    /\ ended' = "uninstall" /\ endedPurge' = purge /\ endedFailed' = failedRun   \* synth: this run ran to its end
    /\ UNCHANGED <<purge, mem, Disk, kills, Running>>   \* synth: frame

SetupStep ==   \* synth: setup's steps
    \/ SetupQ \/ SetupQPlugin \/ SetupKiro \/ SetupKiroClaim \/ SetupKiroInstall \/ SetupKiroRecorded \/ SetupKiroFailed
    \/ SetupAmp \/ SetupAmpAdd \/ SetupAmpRecorded \/ SetupAmpFailed \/ SetupEnds
UninstallStep ==   \* synth: uninstall's steps
    \/ UninstallQ \/ UninstallQMarket \/ UninstallKiro \/ UninstallKiroRemove \/ UninstallKiroForget \/ UninstallAmp
    \/ UninstallAmpRemove \/ UninstallAmpForget \/ UninstallSaves \/ UninstallCommand \/ UninstallCopyFiles \/ UninstallCopyRecord
    \/ UninstallCopyFolders \/ UninstallPurgeRecord \/ UninstallPurgeTools \/ UninstallEnds

RemovedByHand ==
    /\ run = "idle"   \* synth: the person runs the command a message of setup or uninstall named
    /\ \/ "kiro" \in told /\ power # NoPower /\ power' = NoPower /\ UNCHANGED pldb /\ told' = told \ {"kiro"}   \* src: "If it is, remove it with `kiro-cli powers uninstall pdd-kit`"
       \/ "amp" \in told /\ pldb # "none" /\ pldb' = "none" /\ UNCHANGED power /\ told' = told \ {"amp"}   \* src: "If it is, remove it with `amp mcp remove pldb`"
    /\ Changed /\ UNCHANGED <<qMarket, qPlugin, cmd, copy, tools, version>>   \* synth: frame

Person == Install \/ PowerByHand \/ PldbByHand \/ RemovedByHand   \* synth: the person's steps between runs

Next == Starts("setup") \/ Starts("uninstall") \/ Person \/ Kill \/ SetupStep \/ UninstallStep   \* synth: every step

Spec == Init /\ [][Next]_vars   \* synth: safety only: the properties are invariants and step properties
=============================================================================
