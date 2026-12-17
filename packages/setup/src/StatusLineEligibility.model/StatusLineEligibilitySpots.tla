--------------------- MODULE StatusLineEligibilitySpots ---------------------
EXTENDS StatusLineEligibility

Absent == [link |-> FALSE, body |-> "gone"]
Dangling == [link |-> TRUE, body |-> "gone"]
Linked == [link |-> TRUE, body |-> "empty"]
Listed == [link |-> TRUE, body |-> "kit"]

Offer(route, pct, mode, file) ==
    phase = "done" /\ entry = <<file>> /\ req = [route |-> route, percent |-> pct, mode |-> mode, dry |-> FALSE]

Missing == Offer("winCopilot", FALSE, "yes", Absent)
SpotCreatesCopilot == Missing => result = "added" /\ disk = <<[link |-> FALSE, body |-> "kit"]>> /\ rec = "created"
RefutedSkipsCopilot == Missing => disk = entry

Through == Offer("copilot", TRUE, "ask", Linked)
SpotShellLink == Through => asked /\ result = "added" /\ disk = <<Listed>> /\ rec = "edited"
RefutedShellPercent == Through => result = "percent"

Gone == Offer("claude", FALSE, "yes", Dangling)
SpotGoneTarget == Gone => result = "dangling" /\ disk = entry /\ rec = "none"
RefutedReplacesLink == Gone => ~disk[1].link

Silent == Offer("droid", FALSE, "skip", Dangling)
SpotNoTerminal == Silent => result = "skip" /\ ~asked /\ disk = entry
RefutedAlwaysFails == Silent => result = "dangling"

Percent == Offer("winCopilot", TRUE, "yes", Absent)
SpotPercentKept == Percent => result = "percent" /\ disk = entry /\ rec = "none"
RefutedQuotedPercent == Percent => disk[1].body = "kit"

Both == Offer("winCopilot", TRUE, "ask", Dangling)
SpotCommandFirst == Both => result = "percent" /\ disk = entry /\ ~asked
RefutedLinkFirst == Both => result = "dangling"

PluginCall(route, files) == phase = "done" /\ ~req.dry /\ req.route = route /\ entry = files
BrokenTui == PluginCall("install", <<Absent, Dangling, Absent>>)
SpotPreflightTui == BrokenTui => result = "dangling" /\ fault = 2 /\ disk = entry
RefutedPartialInstall == BrokenTui => disk[1].body = "kit"

IgnoreCli == PluginCall("install", <<Linked, Listed, Dangling>>)
SpotSkipCli == IgnoreCli => result = "installed" /\ disk = <<Listed, Listed, Dangling>>
RefutedChecksCli == IgnoreCli => result = "dangling"

BrokenCli == PluginCall("uninstall", <<Listed, Listed, Dangling>>)
SpotPreflightCli == BrokenCli => result = "dangling" /\ fault = 3 /\ disk = entry
RefutedPartialRemoval == BrokenCli => disk[1].body = "empty"

LiveCli == PluginCall("uninstall", <<Absent, Linked, Listed>>)
SpotRemoveCli == LiveCli => result = "removed" /\ disk = <<Absent, Linked, Linked>>
RefutedLeftCli == LiveCli => disk[3] = Listed
============================================================================
