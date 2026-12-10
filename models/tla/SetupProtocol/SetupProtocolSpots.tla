------------------------- MODULE SetupProtocolSpots -------------------------
(***************************************************************************)
(* SPOTs: small stories of setup and uninstall runs, each a fixed script:  *)
(* the disk before it, which command runs next, where a run is killed or a *)
(* command fails, and what the person changes between runs. The model's    *)
(* own steps in each run follow. Each Spot* invariant must hold when the   *)
(* story is done; each Refuted* invariant is a claim the intent rejects,   *)
(* and TLC must give a counterexample for it, which also shows the story   *)
(* can end.                                                                *)
(* BadSpec holds fixed behaviors, each one state or one step: broken ones  *)
(* (BadCases), each of which one property of SetupProtocolSpec must reject *)
(* (the RefutedSpec properties), and good ones (GoodCases), which every    *)
(* property must accept (SpotSpecAcceptsGood).                             *)
(***************************************************************************)
EXTENDS SetupProtocol, Sequences

VARIABLES story, spc
trackedVars == <<vars, story, spc>>

Intended == INSTANCE SetupProtocolSpec

Setup(kill, fail) == [k |-> "setup", purge |-> FALSE, kill |-> kill, fail |-> fail]
Uninstall(purging, kill) == [k |-> "uninstall", purge |-> purging, kill |-> kill, fail |-> "none"]
Fresh == Setup("none", "none")
Gone == Uninstall(FALSE, "none")
ByHand(k, what) == [k |-> k, what |-> what]
V1 == [own |-> "pdd", fp |-> "v1"]
Others == [market |-> "other", power |-> [own |-> "other", fp |-> "x"], pldb |-> "custom"]
Clean == [market |-> "none", power |-> NoPower, pldb |-> "none"]

Script(s) ==
    CASE s = "fresh" -> <<Fresh, Gone>>
      [] s = "kiroKilled" -> <<Setup("k4", "none"), Fresh, Gone>>
      [] s = "ampKilled" -> <<Setup("a3", "none"), Fresh, Gone>>
      [] s = "identicalPower" -> <<Setup("k3", "none"), ByHand("powerByHand", "v1"), Fresh, Gone>>
      [] s = "identicalPldb" -> <<Setup("a2", "none"), ByHand("pldbByHand", "same"), Gone>>
      [] s = "removedThenSetup" -> <<Setup("k4", "none"), Fresh, ByHand("removedByHand", "kiro"), Fresh, Gone>>
      [] s = "removeKilled" -> <<Fresh, Uninstall(FALSE, "k4"), ByHand("powerByHand", "v1"), Gone>>
      [] s = "ampRemoveKilled" -> <<Fresh, Uninstall(FALSE, "a2"), Gone>>
      [] s = "kiroFails" -> <<Setup("none", "kiro")>>
      [] s = "ampFails" -> <<Setup("none", "amp")>>
      [] s = "others" -> <<Fresh, Gone>>
      [] s = "purgeAfterStopped" -> <<Setup("k4", "none"), Uninstall(TRUE, "none")>>
      [] s = "updateKilled" -> <<Fresh, ByHand("install", "v2"), Setup("k4", "none"), Fresh>>

Start(s) == IF s = "others" THEN Others ELSE Clean

Stories == {"fresh", "kiroKilled", "ampKilled", "identicalPower", "identicalPldb", "removedThenSetup", "removeKilled",
            "ampRemoveKilled", "kiroFails", "ampFails", "others", "purgeAfterStopped", "updateKilled"}

\* The person's step or the run the script names next, when no run runs.
ScriptStep ==
    /\ run = "idle" /\ spc <= Len(Script(story))
    /\ LET e == Script(story)[spc] IN
         CASE e.k = "setup" -> Starts("setup")
           [] e.k = "uninstall" -> Starts("uninstall") /\ purge' = e.purge
           [] e.k = "install" -> Install /\ version' = e.what
           [] e.k = "powerByHand" -> PowerByHand /\ power'.fp = e.what
           [] e.k = "pldbByHand" -> PldbByHand /\ pldb' = e.what
           [] e.k = "removedByHand" -> RemovedByHand /\ IF e.what = "kiro" THEN power' = NoPower ELSE pldb' = "none"
    /\ spc' = spc + 1 /\ UNCHANGED story

\* A step of the run the script started: killed where the script says, its commands failing where it says.
RunStep ==
    /\ run # "idle"
    /\ LET e == Script(story)[spc - 1] IN
         /\ IF pc = e.kill THEN Kill ELSE SetupStep \/ UninstallStep
         /\ run = "setup" /\ pc = "k3" => (pc' = "k5" <=> e.fail = "kiro")
         /\ run = "setup" /\ pc = "a2" => (pc' = "a4" <=> e.fail = "amp")
    /\ UNCHANGED <<story, spc>>

SpotsInit ==
    /\ Init /\ story \in Stories /\ spc = 1
    /\ qMarket = Start(story).market /\ power = Start(story).power /\ pldb = Start(story).pldb

SpotsSpec == SpotsInit /\ [][ScriptStep \/ RunStep]_trackedVars

Done(s) == story = s /\ spc > Len(Script(story)) /\ run = "idle"

\* A setup and an uninstall add and remove every integration.
SpotFreshRemovesAll == Done("fresh") => power = NoPower /\ pldb = "none" /\ qMarket = "none" /\ qPlugin = "none" /\ cmd = "none"
\* A power installed by a setup killed before it recorded it stays, named with the command that removes it.
SpotKiroKilledLeftAndNamed == Done("kiroKilled") => power = V1 /\ "kiro" \in told
\* A pldb server added by a setup killed before it recorded it stays, named with the command that removes it.
SpotAmpKilledLeftAndNamed == Done("ampKilled") => pldb = "pdd" /\ "amp" \in told
\* A power identical to setup's, copied in by hand after a setup killed before Kiro CLI ran, stays and is named.
SpotIdenticalPowerKept == Done("identicalPower") => power = [own |-> "other", fp |-> "v1"] /\ "kiro" \in told
\* A pldb server identical to setup's, added by hand after a setup killed before Amp ran, stays and is named.
SpotIdenticalPldbKept == Done("identicalPldb") => pldb = "same" /\ "amp" \in told
\* Once the person removes the power a message named, setup installs it again and uninstall removes it.
SpotRemovedThenSetUp == Done("removedThenSetup") => power = NoPower /\ (recFile => rec.kPower = "none")
\* A power copied in by hand after an uninstall killed right after removing setup's stays and is named.
SpotCopiedAfterRemovalKept == Done("removeKilled") => power = [own |-> "other", fp |-> "v1"] /\ "kiro" \in told
\* A pldb server an uninstall killed before removing it leaves stays, named with the command that removes it.
SpotAmpRemoveKilledNamed == Done("ampRemoveKilled") => pldb = "pdd" /\ "amp" \in told
\* A Kiro CLI install that fails records no power and leaves no claim.
SpotKiroFailRecordsNothing == Done("kiroFails") => power = NoPower /\ rec.kPower = "none" /\ ~rec.kPending /\ endedFailed
\* An Amp add that fails records no server and leaves no claim.
SpotAmpFailRecordsNothing == Done("ampFails") => pldb = "none" /\ ~rec.ampPldb /\ ~rec.ampPending /\ endedFailed
\* Another source's marketplace, power and pldb server stay through a setup and an uninstall.
SpotOthersKept == Done("others") => qMarket = "other" /\ power = Others.power /\ pldb = "custom"
\* An uninstall --purge after a stopped setup leaves no record, and leaves the power, named.
SpotPurgeAfterStopped == Done("purgeAfterStopped") => ~recFile /\ power = V1 /\ "kiro" \in told
\* An update killed while Kiro CLI installed the new power leaves it, named, and its record isn't taken as the new one's.
SpotUpdateKilledNamed == Done("updateKilled") => power = [own |-> "pdd", fp |-> "v2"] /\ rec.kPower # "v2" /\ "kiro" \in told

RefutedFreshLeavesPldb == Done("fresh") => pldb # "none"
RefutedKiroKilledRemoved == Done("kiroKilled") => power = NoPower
RefutedAmpKilledRemoved == Done("ampKilled") => pldb = "none"
RefutedIdenticalPowerRemoved == Done("identicalPower") => power = NoPower
RefutedIdenticalPldbRemoved == Done("identicalPldb") => pldb = "none"
RefutedRemovedThenSetUpLeft == Done("removedThenSetup") => power # NoPower
RefutedCopiedAfterRemovalRemoved == Done("removeKilled") => power = NoPower
RefutedAmpRemoveKilledRemoved == Done("ampRemoveKilled") => pldb = "none"
RefutedKiroFailClaimLeft == Done("kiroFails") => rec.kPending
RefutedAmpFailRecorded == Done("ampFails") => rec.ampPldb
RefutedOthersPldbRemoved == Done("others") => pldb = "none"
RefutedPurgeKeepsRecord == Done("purgeAfterStopped") => recFile
RefutedUpdateKilledTaken == Done("updateKilled") => rec.kPower = "v2"

(***************************************************************************)
(* BadSpec: fixed behaviors over every variable, one state or one step.    *)
(***************************************************************************)

Recorded == [kPower |-> "v1", kPending |-> FALSE, ampPldb |-> TRUE, ampPending |-> FALSE]
SetUpState == [run |-> "idle", pc |-> "none", purge |-> FALSE, mem |-> Empty, rec |-> Recorded, recFile |-> TRUE,
               qMarket |-> "ours", qPlugin |-> "ours", power |-> V1, pldb |-> "pdd", cmd |-> "ours", copy |-> "ours",
               tools |-> "ours", version |-> "v1", kills |-> 0, ended |-> "setup", endedPurge |-> FALSE, failedRun |-> FALSE,
               endedFailed |-> FALSE, told |-> {}, saying |-> {}]
RemovedState == [SetUpState EXCEPT !.ended = "uninstall", !.qMarket = "none", !.qPlugin = "none", !.power = NoPower,
                 !.pldb = "none", !.cmd = "none", !.copy = "none", !.rec = Empty]
PurgedState == [RemovedState EXCEPT !.endedPurge = TRUE, !.recFile = FALSE, !.tools = "none"]
Busy == [SetUpState EXCEPT !.run = "setup", !.pc = "k", !.ended = "none"]
Pair(a, b) == <<a, b>>

BadTrace(s) ==
    CASE s = "kiroUnrecorded" -> <<[SetUpState EXCEPT !.rec.kPower = "none"]>>
      [] s = "kiroClaimLeft" -> <<[SetUpState EXCEPT !.rec.kPending = TRUE]>>
      [] s = "noPower" -> <<[SetUpState EXCEPT !.power = NoPower, !.rec.kPower = "none"]>>
      [] s = "ampUnrecorded" -> <<[SetUpState EXCEPT !.rec.ampPldb = FALSE]>>
      [] s = "ampClaimLeft" -> <<[SetUpState EXCEPT !.rec.ampPending = TRUE]>>
      [] s = "noPldb" -> <<[SetUpState EXCEPT !.pldb = "none", !.rec.ampPldb = FALSE]>>
      [] s = "othersPldbRecorded" -> <<[SetUpState EXCEPT !.pldb = "custom"]>>
      [] s = "pluginMissing" -> <<[SetUpState EXCEPT !.qPlugin = "none"]>>
      [] s = "claimsOthersPldb" -> <<[SetUpState EXCEPT !.pldb = "same", !.endedFailed = TRUE]>>
      [] s = "claimsOthersPower" -> <<[SetUpState EXCEPT !.power = [own |-> "other", fp |-> "v1"], !.endedFailed = TRUE]>>
      [] s = "marketLeft" -> <<[RemovedState EXCEPT !.qMarket = "ours"]>>
      [] s = "pluginLeft" -> <<[RemovedState EXCEPT !.qPlugin = "ours"]>>
      [] s = "powerLeft" -> <<[RemovedState EXCEPT !.power = V1]>>
      [] s = "pldbLeft" -> <<[RemovedState EXCEPT !.pldb = "pdd"]>>
      [] s = "kiroRecordLeft" -> <<[RemovedState EXCEPT !.rec.kPower = "v1"]>>
      [] s = "ampRecordLeft" -> <<[RemovedState EXCEPT !.rec.ampPldb = TRUE]>>
      [] s = "commandLeft" -> <<[RemovedState EXCEPT !.cmd = "ours"]>>
      [] s = "copyLeft" -> <<[RemovedState EXCEPT !.copy = "partial"]>>
      [] s = "uninstallClaimsOthers" -> <<[RemovedState EXCEPT !.power = [own |-> "other", fp |-> "v1"], !.rec.kPower = "v1", !.told = {"kiro"}]>>
      [] s = "purgeRecordLeft" -> <<[PurgedState EXCEPT !.recFile = TRUE]>>
      [] s = "purgeToolsLeft" -> <<[PurgedState EXCEPT !.tools = "ours"]>>
      [] s = "takesOthersPower" -> Pair([Busy EXCEPT !.power = [own |-> "other", fp |-> "v1"]], [Busy EXCEPT !.power = NoPower])
      [] s = "takesOthersPldb" -> Pair([Busy EXCEPT !.pldb = "same"], [Busy EXCEPT !.pldb = "none"])
      [] s = "replacesCustomPldb" -> Pair([Busy EXCEPT !.pldb = "custom"], [Busy EXCEPT !.pldb = "pdd"])
      [] s = "replacesOthersMarket" -> Pair([Busy EXCEPT !.qMarket = "other"], [Busy EXCEPT !.qMarket = "none"])
      [] s = "commandAfterCopy" -> <<[RemovedState EXCEPT !.ended = "none", !.cmd = "ours"]>>
      [] s = "setUp" -> <<SetUpState>>
      [] s = "removed" -> <<RemovedState>>
      [] s = "purged" -> <<PurgedState>>
      [] s = "powerNamed" -> <<[SetUpState EXCEPT !.rec.kPower = "none", !.told = {"kiro"}]>>
      [] s = "pldbNamed" -> <<[SetUpState EXCEPT !.rec.ampPldb = FALSE, !.told = {"amp"}]>>
      [] s = "othersKeptBySetup" -> <<[SetUpState EXCEPT !.qMarket = "other", !.qPlugin = "none", !.power = Others.power, !.pldb = "same", !.rec = Empty]>>
      [] s = "namedLeftByUninstall" -> <<[RemovedState EXCEPT !.power = V1, !.pldb = "same", !.told = {"kiro"}]>>
      [] s = "failedSetup" -> <<[SetUpState EXCEPT !.power = NoPower, !.rec.kPower = "none", !.endedFailed = TRUE]>>
      [] s = "keepsOthers" -> Pair([Busy EXCEPT !.power = Others.power, !.pldb = "custom", !.qMarket = "other"], [Busy EXCEPT !.power = Others.power, !.pldb = "custom", !.qMarket = "other", !.pc = "a"])

BadCases == {"kiroUnrecorded", "kiroClaimLeft", "noPower", "ampUnrecorded", "ampClaimLeft", "noPldb", "othersPldbRecorded",
             "pluginMissing", "claimsOthersPldb", "claimsOthersPower", "marketLeft", "pluginLeft", "powerLeft", "pldbLeft",
             "kiroRecordLeft", "ampRecordLeft", "commandLeft", "copyLeft", "uninstallClaimsOthers", "purgeRecordLeft",
             "purgeToolsLeft", "takesOthersPower", "takesOthersPldb", "replacesCustomPldb", "replacesOthersMarket",
             "commandAfterCopy"}
GoodCases == {"setUp", "removed", "purged", "powerNamed", "pldbNamed", "othersKeptBySetup", "namedLeftByUninstall", "failedSetup",
              "keepsOthers"}

Is(st) ==
    /\ run = st.run /\ pc = st.pc /\ purge = st.purge /\ mem = st.mem /\ rec = st.rec /\ recFile = st.recFile
    /\ qMarket = st.qMarket /\ qPlugin = st.qPlugin /\ power = st.power /\ pldb = st.pldb /\ cmd = st.cmd /\ copy = st.copy
    /\ tools = st.tools /\ version = st.version /\ kills = st.kills /\ ended = st.ended /\ endedPurge = st.endedPurge
    /\ failedRun = st.failedRun /\ endedFailed = st.endedFailed /\ told = st.told /\ saying = st.saying
Becomes(st) ==
    /\ run' = st.run /\ pc' = st.pc /\ purge' = st.purge /\ mem' = st.mem /\ rec' = st.rec /\ recFile' = st.recFile
    /\ qMarket' = st.qMarket /\ qPlugin' = st.qPlugin /\ power' = st.power /\ pldb' = st.pldb /\ cmd' = st.cmd /\ copy' = st.copy
    /\ tools' = st.tools /\ version' = st.version /\ kills' = st.kills /\ ended' = st.ended /\ endedPurge' = st.endedPurge
    /\ failedRun' = st.failedRun /\ endedFailed' = st.endedFailed /\ told' = st.told /\ saying' = st.saying

BadStep == spc < Len(BadTrace(story)) /\ Becomes(BadTrace(story)[spc + 1]) /\ spc' = spc + 1 /\ UNCHANGED story
BadSpec == story \in BadCases \cup GoodCases /\ spc = 1 /\ Is(BadTrace(story)[1]) /\ [][BadStep]_trackedVars

RefutedSpecKiroUnrecorded == [](story = "kiroUnrecorded" => Intended!SetupFinishes)
RefutedSpecKiroClaimLeft == [](story = "kiroClaimLeft" => Intended!SetupFinishes)
RefutedSpecNoPower == [](story = "noPower" => Intended!SetupFinishes)
RefutedSpecAmpUnrecorded == [](story = "ampUnrecorded" => Intended!SetupFinishes)
RefutedSpecAmpClaimLeft == [](story = "ampClaimLeft" => Intended!SetupFinishes)
RefutedSpecNoPldb == [](story = "noPldb" => Intended!SetupFinishes)
RefutedSpecOthersPldbRecorded == [](story = "othersPldbRecorded" => Intended!SetupFinishes)
RefutedSpecPluginMissing == [](story = "pluginMissing" => Intended!SetupFinishes)
RefutedSpecClaimsOthersPldb == [](story = "claimsOthersPldb" => Intended!SetupFinishes)
RefutedSpecClaimsOthersPower == [](story = "claimsOthersPower" => Intended!SetupFinishes)
RefutedSpecMarketLeft == [](story = "marketLeft" => Intended!UninstallFinishes)
RefutedSpecPluginLeft == [](story = "pluginLeft" => Intended!UninstallFinishes)
RefutedSpecPowerLeft == [](story = "powerLeft" => Intended!UninstallFinishes)
RefutedSpecPldbLeft == [](story = "pldbLeft" => Intended!UninstallFinishes)
RefutedSpecKiroRecordLeft == [](story = "kiroRecordLeft" => Intended!UninstallFinishes)
RefutedSpecAmpRecordLeft == [](story = "ampRecordLeft" => Intended!UninstallFinishes)
RefutedSpecCommandLeft == [](story = "commandLeft" => Intended!UninstallFinishes)
RefutedSpecCopyLeft == [](story = "copyLeft" => Intended!UninstallFinishes)
RefutedSpecUninstallClaimsOthers == [](story = "uninstallClaimsOthers" => Intended!UninstallFinishes)
RefutedSpecPurgeRecordLeft == [](story = "purgeRecordLeft" => Intended!UninstallFinishes)
RefutedSpecPurgeToolsLeft == [](story = "purgeToolsLeft" => Intended!UninstallFinishes)
RefutedSpecTakesOthersPower == [][story = "takesOthersPower" => Intended!KeepsOthers]_trackedVars
RefutedSpecTakesOthersPldb == [][story = "takesOthersPldb" => Intended!KeepsOthers]_trackedVars
RefutedSpecReplacesCustomPldb == [][story = "replacesCustomPldb" => Intended!KeepsOthers]_trackedVars
RefutedSpecReplacesOthersMarket == [][story = "replacesOthersMarket" => Intended!KeepsOthers]_trackedVars
RefutedSpecCommandAfterCopy == [](story = "commandAfterCopy" => Intended!CommandGoesFirst)

\* Every property of SetupProtocolSpec accepts every good case.
SpotSpecAcceptsGood ==
    /\ [](story \in GoodCases => Intended!SetupFinishes /\ Intended!UninstallFinishes /\ Intended!CommandGoesFirst)
    /\ [][(story \in GoodCases) => Intended!KeepsOthers]_trackedVars
=============================================================================
