------------------------- MODULE TraceSetupProtocol -------------------------
(***************************************************************************)
(* Trace replay: Log is what recorded runs of the real `pdd-kit setup` and *)
(* `pdd-kit uninstall --yes`, with fake agents' CLIs, left on disk, and    *)
(* what the person changed between them, in order. Its first entry is the  *)
(* disk before any run; each later one is a run or a step of the person's, *)
(* with the disk after it. A run's entry also says where a fake agent      *)
(* killed it, if one did, else its exit status, and which integrations its *)
(* output named with the command that removes them. TraceSpec keeps the    *)
(* behaviors of SetupProtocol that start each run, take each step of the   *)
(* person's, and end each run where the log does, with the same disk       *)
(* after each and the same integrations named; the runs' own steps, and    *)
(* the installer run again between runs, are unobserved. TLC violating     *)
(* TraceUnfinished means some behavior of the model matches the whole      *)
(* log; finishing without a violation means none does, a disagreement      *)
(* between the model and the code.                                         *)
(* The disk as the log sees it: Kiro CLI's power by whether its files are  *)
(* exactly those PDD Kit's version installs ("v1") or not ("x"); Amp's     *)
(* pldb server by whether its entry is exactly setup's ("setups"), which   *)
(* the model's "pdd" and "same" both are; agent q's marketplace;           *)
(* setup's record. Who put an item there is the model's ghost, never seen. *)
(***************************************************************************)
EXTENDS SetupProtocol, Sequences

CONSTANT Log

VARIABLES i, startTold
traceVars == <<vars, i, startTold>>

\* Whether the disk given matches entry e's.
Seen(e, pw, pl, qm, rf, rc) ==
    /\ IF e.power = "none" THEN pw = NoPower ELSE pw # NoPower /\ pw.fp = e.power
    /\ pl \in CASE e.pldb = "none" -> {"none"} [] e.pldb = "setups" -> {"pdd", "same"} [] OTHER -> {"custom"}
    /\ qm = e.market
    /\ rf = e.recFile
    /\ rf => rc = e.rec

\* Where the model's run is when a fake agent kills it at the step e names.
KilledAt(e) ==
    CASE e.killed = "before-powers-install" -> "k3"
      [] e.killed = "powers-install" -> "k4"
      [] e.killed = "powers-uninstall" -> "k4"
      [] e.killed = "before-mcp-add" -> "a2"
      [] e.killed = "mcp-add" -> "a3"
      [] e.killed = "before-mcp-remove" -> "a2"

PersonTakes(e) ==
    CASE e.k = "powerByHand" -> PowerByHand
      [] e.k = "pldbByHand" -> PldbByHand
      [] e.k = "removedByHand" -> RemovedByHand
      [] OTHER -> FALSE

\* The exit status of the run that ends now: setup's is 1 when one of its commands failed or it refused an agent's item.
Status == IF run = "setup" /\ (failedRun \/ saying # {} \/ qMarket = "other") THEN 1 ELSE 0

\* The run that runs ends as entry e says: killed where it says, or run to its end with its status, with its disk, naming what it named.
RunEnds(e) ==
    /\ Seen(e, power', pldb', qMarket', recFile', rec')
    /\ IF e.killed = "none" THEN kills' = kills /\ e.status = Status ELSE kills' = kills + 1 /\ pc = KilledAt(e)
    /\ e.named \subseteq told'
    /\ told' \ startTold \subseteq e.named

TraceInit == Init /\ i = 1 /\ startTold = {} /\ Log[1].k = "start" /\ Seen(Log[1], power, pldb, qMarket, recFile, rec)

TraceNext ==
    \/ /\ run = "idle" /\ i < Len(Log)
       /\ LET e == Log[i + 1] IN
            IF e.k \in {"setup", "uninstall"}
            THEN /\ Starts(e.k) /\ startTold' = told
                 /\ e.k = "uninstall" => purge' = e.purge
            ELSE PersonTakes(e) /\ Seen(e, power', pldb', qMarket', recFile', rec') /\ UNCHANGED startTold
       /\ i' = i + 1
    \/ /\ run = "idle" /\ Install /\ version' = version /\ UNCHANGED <<i, startTold>>
    \/ /\ run # "idle" /\ Next /\ UNCHANGED <<i, startTold>>
       /\ run' = "idle" => RunEnds(Log[i])

TraceSpec == TraceInit /\ [][TraceNext]_traceVars

TraceUnfinished == i < Len(Log) \/ run # "idle"
=============================================================================
