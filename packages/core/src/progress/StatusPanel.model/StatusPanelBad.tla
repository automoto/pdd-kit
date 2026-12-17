---------------------------- MODULE StatusPanelBad ---------------------------
EXTENDS StatusPanelSpots

RefutedPanelIndex == story = "pointer" /\ n = 3 => s.selected = "plan"
RefutedPanelOldReply == story = "same" /\ n = 9 => s.visible.chat = "unreachable"
RefutedPanelQuickKey == story = "replace" /\ n = 9 => s.pasted = "first"
RefutedPanelNewestRead == story = "cache" /\ n = 12 => s.visible.chat = "unreachable"
=============================================================================
