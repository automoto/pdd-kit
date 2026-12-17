----------------------- MODULE McpProgressSpots -----------------------
EXTENDS McpProgress
VARIABLES story, step
Stories == {"tool", "thread", "sibling", "above", "withdraw", "grant", "repeat", "stale", "late", "plain", "plugin", "bad", "error", "other", "after"}
Call(k) == <<"call", k>>
Reply(n, fs) == <<"reply", n, fs>>
Grant(n, fs) == <<Reply(n, fs), <<"apply", n>>>>
AskAgain(fs) == <<"notify">> \o Grant(2, fs)
CheckPath == <<"wake", "folder", "lookup", "file">>
Finish == <<"validate", "write">>
Success == CheckPath \o <<"line">> \o Finish
Script ==
    CASE story = "tool" -> <<Call("tool")>> \o Grant(1, <<"B", "A">>) \o Success
      [] story = "thread" -> <<Call("A")>> \o Grant(1, <<"B", "A">>) \o Success
      [] story = "sibling" -> <<Call("B")>> \o Grant(1, <<"A">>) \o <<"wake", "folder">> \o Finish
      [] story = "above" -> <<Call("sub")>> \o Grant(1, <<"sub">>) \o CheckPath \o Finish
      [] story = "withdraw" -> <<Call("sub")>> \o Grant(1, <<"A">>) \o CheckPath \o <<"line">>
                              \o AskAgain(<<"sub">>) \o <<"validate">> \o CheckPath \o Finish
      [] story = "grant" -> <<Call("tool")>> \o Grant(1, <<>>) \o <<"wake">> \o AskAgain(<<"B">>) \o <<"validate">> \o Success
      [] story = "repeat" -> <<Call("tool")>> \o Grant(1, <<"A">>) \o CheckPath \o <<"line">>
                            \o AskAgain(<<"A">>) \o <<"validate">> \o CheckPath \o <<"absent">> \o Finish
      [] story = "stale" -> <<Call("default"), Reply(1, <<"A">>)>> \o AskAgain(<<"B">>) \o <<<<"apply", 1>>, "wake">> \o Success
      [] story = "late" -> <<Call("A"), "timeout", Reply(1, <<"A">>), "wake">> \o Finish
      [] story = "plain" -> <<Call("B")>> \o Success
      [] story = "plugin" -> <<Call("tool"), "wake">> \o Finish
      [] story = "bad" -> <<Call("default")>> \o CheckPath \o <<"diagnostic">> \o Finish
      [] story = "error" -> <<Call("tool")>> \o CheckPath \o <<"throw">> \o Finish
      [] story = "other" -> <<Call("other"), "write">>
      [] story = "after" -> <<Call("A")>> \o Grant(1, <<"A">>) \o CheckPath \o <<"line", "validate">> \o AskAgain(<<>>) \o <<"write">>

Do(e) ==
    CASE e = "notify" -> Notify
      [] e = "timeout" -> Reject(1)
      [] e = "wake" -> Wake
      [] e = "folder" -> FolderCheck
      [] e = "lookup" -> Lookup(FALSE)
      [] e = "file" -> FileCheck
      [] e = "validate" -> Validate
      [] e = "write" -> Write
      [] e \in Views -> ReadView(e)
      [] OTHER -> CASE e[1] = "call" -> Start(e[2])
                    [] e[1] = "reply" -> Receive(e[2], e[3])
                    [] e[1] = "apply" -> Apply(e[2])

Examples == Init /\ story \in Stories /\ step = 1
            /\ cap = (story \notin {"plain", "plugin", "bad", "error"})
            /\ started = (IF story = "plugin" THEN "none" ELSE "A")
Play == IF step <= Len(Script)
        THEN Do(Script[step]) /\ step' = step + 1 /\ UNCHANGED story
        ELSE pc = "sent" /\ UNCHANGED <<vars, step, story>>
EndOf(s) == story = s /\ step > Len(Script)
Gives(s, result) == EndOf(s) => output = <<result>>

SpotToolFirst == Gives("tool", <<"text", "B">>)
SpotThreadOverrides == Gives("thread", <<"tree", "A">>)
SpotSiblingDenied == Gives("sibling", <<"tree", "neutral">>)
SpotAboveDenied == Gives("above", <<"tree", "neutral">>)
SpotCachedRetry == EndOf("withdraw") => cache["sub"] = "A" /\ output = <<<<"tree", "neutral">>>>
SpotRetryDenial == Gives("grant", <<"text", "B">>)
SpotRepeatedRoots == EndOf("repeat") => attempt.epoch = 2 /\ output = <<<<"text", "neutral">>>>
SpotStaleResolution == Gives("stale", <<"tree", "B">>)
SpotTimeout == Gives("late", <<"tree", "neutral">>)
SpotNoCapability == Gives("plain", <<"tree", "B">>)
SpotPlugin == Gives("plugin", <<"text", "neutral">>)
SpotUnreadable == Gives("bad", <<"tree", "unreadable">>)
SpotException == Gives("error", <<"text", "neutral">>)
SpotOtherUri == EndOf("other") => asked = 0 /\ output = <<<<"empty">>>>
SpotAfterCheck == EndOf("after") => fence = {} /\ output = <<<<"tree", "A">>>>

RefutedToolSecond == Gives("tool", <<"text", "A">>)
RefutedThreadUsesWorkspace == Gives("thread", <<"tree", "B">>)
RefutedSiblingFallback == Gives("sibling", <<"tree", "A">>)
RefutedAboveShown == Gives("above", <<"tree", "A">>)
RefutedCacheGrants == Gives("withdraw", <<"tree", "A">>)
RefutedKeepDenial == Gives("grant", <<"text", "neutral">>)
RefutedStaleWins == Gives("stale", <<"tree", "A">>)
RefutedLateWins == Gives("late", <<"tree", "A">>)
RefutedNoCapabilityDenies == Gives("plain", <<"tree", "neutral">>)
RefutedPluginShown == Gives("plugin", <<"text", "A">>)
RefutedUnreadableHidden == Gives("bad", <<"tree", "neutral">>)
RefutedExceptionShown == Gives("error", <<"text", "unreadable">>)
RefutedOtherUriReads == Gives("other", <<"tree", "neutral">>)
RefutedCheckAtWrite == Gives("after", <<"tree", "neutral">>)

\* Negative control: both settled answers grant A. Only the request number distinguishes a stale return.
Intent == INSTANCE McpProgressSpec
RepeatedRoots == Examples /\ story = "repeat"
SkipRetry == CASE pc = "validate" /\ asked = 2 /\ req[2] = "done" ->
                    pc' = "return" /\ UNCHANGED <<session, roots, input, waiting, attempt, cache, output, story, step>>
               [] pc = "return" -> UNCHANGED <<vars, story, step>>
               [] OTHER -> Play
RefutedSpecAcceptsStaleReturn == Intent!LatestAtReturn
=========================================================================
