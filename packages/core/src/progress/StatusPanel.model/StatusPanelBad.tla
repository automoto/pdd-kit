---------------------------- MODULE StatusPanelBad ---------------------------
EXTENDS StatusPanelSpots

RefutedPanelIndex == story = "pointer" /\ n = 3 => s.selected = "plan"
RefutedPanelOldReply == story = "same" /\ n = 9 => s.visible.chat = "unreachable"
RefutedPanelQuickKey == story = "replace" /\ n = 9 => s.pasted = "first"
RefutedPanelNewestRead == story = "cache" /\ n = 12 => s.visible.chat = "unreachable"
RefutedPanelViewSelection == story = "view" /\ n = 3 => s.selected = "plan"
RefutedPanelFoldPreview == story = "fold" /\ n = 3 => s.target = "fold"
RefutedPanelLastMove == story = "drop" /\ n = 4 => s.selected = "jump5"
RefutedPanelFoldHidden == story = "fold" /\ n = 4 => s.rows = Folded4
RefutedPanelOneFold == story = "two" /\ n = 11 => s.expanded = {"fold"}
RefutedPanelLastAnswer == story = "answers" /\ n = 2 => s.selected = "answer2"
RefutedPanelLoadAfterClose == story = "closed" /\ n = 3 => s.rows = <<"old", "plan">>
RefutedPanelJumpUnlinked == story = "linked" /\ n = 10 => s.pasted = ""
RefutedPanelOldTab == story = "tabs" /\ n = 5 => s.plan = "b"
=============================================================================
