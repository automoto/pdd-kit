-------------------------- MODULE ReleaseInstallSpots -----------------------
EXTENDS MCReleaseInstall

Upgrade == [host |-> "bash", old |-> TRUE, mode |-> "normal", path |-> "web",
            auth |-> "primary", verifier |-> "capable", fault |-> "ok"]
Pinned == [Upgrade EXCEPT !.path = "pin", !.mode = "minimal"]
Retry == [Upgrade EXCEPT !.path = "api", !.auth = "stale", !.mode = "dry"]
Limited == [Retry EXCEPT !.path = "outage"]
Corrupt == [Upgrade EXCEPT !.fault = "digest"]
Unverified == [Upgrade EXCEPT !.fault = "verify"]
BadCli == [Upgrade EXCEPT !.host = "windows", !.fault = "cli"]
SetupFailed == [Upgrade EXCEPT !.fault = "setup"]
Stories == {Upgrade, Pinned, Retry, Limited, Corrupt, Unverified, BadCli, SetupFailed}
Story == (\E i \in Stories : Start(i)) /\ [][Next]_vars /\ WF_vars(Next)

SpotPublic == input = Upgrade /\ Done =>
    /\ s.pc = "ok" /\ s.live = "new" /\ ~s.warned
    /\ s.events = <<<<"web">>, <<"sums", "0.3.0">>, <<"archive", "0.3.0">>, <<"bundle", "0.3.0">>,
                    <<"verify", "0.3.0">>, <<"npm">>, <<"native">>, <<"cli">>, <<"setup">>>>
SpotPinned == input = Pinned /\ Done =>
    /\ s.pc = "ok" /\ s.events[1] = <<"sums", "v0.3.0">> /\ s.events[4] = <<"verify", "v0.3.0">>
    /\ s.events[Len(s.events)] = <<"cli">>
SpotRetry == input \in {Retry, Limited} /\ Done =>
    /\ s.events = <<<<"web">>, <<"latest", "primary">>, <<"latest", "public">>>>
    /\ (s.pc = "ok" <=> input = Retry) /\ s.live = "old"
SpotRefusals == input \in {Corrupt, Unverified} /\ Done =>
    /\ s.live = "old" /\ s.pc = "error" /\ ~s.warned
    /\ Len(s.events) = (IF input = Corrupt THEN 3 ELSE 5)
SpotRollback == input = BadCli /\ Done => s.live = "old" /\ ~s.backup /\ s.pc = "error"
SpotSetup == input = SetupFailed /\ Done => s.live = "new" /\ s.pc = "error"
=============================================================================
