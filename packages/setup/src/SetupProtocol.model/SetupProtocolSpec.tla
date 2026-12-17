------------------------- MODULE SetupProtocolSpec -------------------------
(***************************************************************************)
(* What `pdd-kit setup` and `pdd-kit uninstall` must guarantee when a run  *)
(* can stop partway and the person changes things between runs, stated     *)
(* from the intent over the variables of SetupProtocol. Its words:         *)
(* - a run "runs to its end" when it returns; ended names the last one     *)
(*   that did since the disk last changed by other means, and the ones     *)
(*   killed before it don't count. A setup in which an agent's command     *)
(*   failed (endedFailed) promises only that setup's record is true;       *)
(* - "set up" for an agent is PDD Kit's integration there and setup's      *)
(*   record naming what setup added that only the record tells apart:      *)
(*   Kiro CLI's power by its fingerprint, Amp's pldb server by its flag;   *)
(* - an integration "left for the person" is one a run left in place and   *)
(*   named with the one command that removes it (told), since it last      *)
(*   changed: setup can't tell whether it is PDD Kit's;                    *)
(* - "another source's" item is one that setup didn't put there: a         *)
(*   marketplace, a power or a pldb server, also one exactly like setup's; *)
(* - setup's record is "true" when no item there that it names as setup's  *)
(*   is another source's.                                                  *)
(***************************************************************************)
VARIABLES run, pc, purge, mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, kills, ended, endedPurge, failedRun, endedFailed, told, saying

vars == <<run, pc, purge, mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, copy, tools, version, kills, ended, endedPurge, failedRun, endedFailed, told, saying>>

RecordTrue ==
    \/ ~recFile
    \/ /\ rec.ampPldb => pldb = "pdd"
       /\ power.own # "none" /\ power.fp = rec.kPower => power.own = "pdd"

SetUp ==
    /\ qMarket = "other" \/ (qMarket = "ours" /\ qPlugin = "ours")
    /\ \/ power.own = "other"
       \/ power.own = "pdd" /\ recFile /\ rec.kPower = power.fp /\ ~rec.kPending
       \/ "kiro" \in told
    /\ \/ pldb = "pdd" /\ recFile /\ rec.ampPldb /\ ~rec.ampPending
       \/ pldb \in {"same", "custom"} /\ ~(recFile /\ rec.ampPldb)
       \/ "amp" \in told

Removed ==
    /\ qMarket # "ours" /\ qPlugin = "none"
    /\ power.own # "pdd" \/ "kiro" \in told
    /\ pldb # "pdd" \/ "amp" \in told
    /\ recFile => ~rec.ampPldb /\ (rec.kPower = "none" \/ "kiro" \in told)
    /\ cmd = "none" /\ copy = "none"
    /\ RecordTrue
    /\ endedPurge => ~recFile /\ tools = "none"

\* A setup that runs to its end after runs stopped partway sets up each agent with a true record, keeps another source's item, or leaves in place and names one it can't tell is PDD Kit's
SetupFinishes == ended = "setup" => (endedFailed \/ SetUp) /\ RecordTrue

\* An uninstall that runs to its end after runs stopped partway removes what setup and the installer added, but what it leaves in place and names, and leaves setup's record true
UninstallFinishes == ended = "uninstall" => Removed

KeepsOthers ==
    run # "idle" =>
        /\ qMarket = "other" => qMarket' = "other"
        /\ power.own = "other" => power' = power
        /\ pldb \in {"same", "custom"} => pldb' = pldb

\* Setup and uninstall never take, change or remove a marketplace, power or pldb server that another source put there, also one exactly like setup's
OthersKept == [][KeepsOthers]_vars

\* Whenever no run runs and the installer's copy isn't whole, the pdd-kit command is gone too: uninstall removes the command before the copy, so no command is left that runs a copy it removed part of
CommandGoesFirst == run = "idle" /\ copy # "ours" => cmd = "none"
=============================================================================
