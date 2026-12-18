import «cli-route.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotCommandWords by
  velvet_vcgen [spotCommandWords]
  simp [Pure.spotCommandWords, isCommandWord_spec]

prove_correct spotToolKeepsOptions by
  velvet_vcgen [spotToolKeepsOptions]
  simp only [Pure.spotToolKeepsOptions]
  have h := routeLeadingWords_spec #["tool", "verus", "--help", "-x", "--"]
  simp at h
  exact h

prove_correct spotSetupKeepsWords by
  velvet_vcgen [spotSetupKeepsWords]
  simp only [Pure.spotSetupKeepsWords]
  have h := routeLeadingWords_spec #["setup", "--dry-run", "--agents", "claude", "--no-such-option"]
  simp at h
  exact h

prove_correct spotUninstallKeepsWords by
  velvet_vcgen [spotUninstallKeepsWords]
  simp only [Pure.spotUninstallKeepsWords]
  have h := routeLeadingWords_spec #["uninstall", "--yes", "--purge"]
  simp at h
  exact h

prove_correct spotHelpUninstall by
  velvet_vcgen [spotHelpUninstall]
  simp only [Pure.spotHelpUninstall]
  have h := routeLeadingWords_spec #["help", "uninstall"]
  simp at h
  exact h

prove_correct spotOptionFirstParses by
  velvet_vcgen [spotOptionFirstParses]
  simp only [Pure.spotOptionFirstParses]
  have h := routeLeadingWords_spec #["--help", "tool"]
  simp at h
  exact h

prove_correct spotUnknownCommand by
  velvet_vcgen [spotUnknownCommand]
  simp only [Pure.spotUnknownCommand]
  have h := routeParsed_spec #["provision"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUnknownCommandBeatsOptions by
  velvet_vcgen [spotUnknownCommandBeatsOptions]
  simp only [Pure.spotUnknownCommandBeatsOptions]
  have h := routeParsed_spec #["provision", "tool"] true true
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUnknownHelpTopic by
  velvet_vcgen [spotUnknownHelpTopic]
  simp only [Pure.spotUnknownHelpTopic]
  have h := routeParsed_spec #["help", "provision"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpTool by
  velvet_vcgen [spotHelpTool]
  simp only [Pure.spotHelpTool]
  have h := routeParsed_spec #["tool"] true false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpMcp by
  velvet_vcgen [spotHelpMcp]
  simp only [Pure.spotHelpMcp]
  have h := routeParsed_spec #["help", "mcp"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotMcpHelpWithWords by
  velvet_vcgen [spotMcpHelpWithWords]
  simp only [Pure.spotMcpHelpWithWords]
  have h := routeParsed_spec #["mcp", "provision"] true false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotMcpWords by
  velvet_vcgen [spotMcpWords]
  simp only [Pure.spotMcpWords]
  have h := routeParsed_spec #["mcp", "a", "b"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotToolAlone by
  velvet_vcgen [spotToolAlone]
  simp only [Pure.spotToolAlone]
  have h := routeLeadingWords_spec #["tool"]
  simp at h
  exact h

prove_correct spotSetupAlone by
  velvet_vcgen [spotSetupAlone]
  simp only [Pure.spotSetupAlone]
  have h := routeLeadingWords_spec #["setup"]
  simp at h
  exact h

prove_correct spotUninstallAlone by
  velvet_vcgen [spotUninstallAlone]
  simp only [Pure.spotUninstallAlone]
  have h := routeLeadingWords_spec #["uninstall"]
  simp at h
  exact h

prove_correct spotHelpSetup by
  velvet_vcgen [spotHelpSetup]
  simp only [Pure.spotHelpSetup]
  have h := routeLeadingWords_spec #["help", "setup"]
  simp at h
  exact h

prove_correct spotNoWordsParse by
  velvet_vcgen [spotNoWordsParse]
  simp only [Pure.spotNoWordsParse]
  have h := routeLeadingWords_spec #[]
  simp at h
  exact h

prove_correct spotHelpSetupMoreParse by
  velvet_vcgen [spotHelpSetupMoreParse]
  simp only [Pure.spotHelpSetupMoreParse]
  have h := routeLeadingWords_spec #["help", "setup", "x"]
  simp at h
  exact h

prove_correct spotHelpToolParse by
  velvet_vcgen [spotHelpToolParse]
  simp only [Pure.spotHelpToolParse]
  have h := routeLeadingWords_spec #["help", "tool"]
  simp at h
  exact h

prove_correct spotHelpAloneParse by
  velvet_vcgen [spotHelpAloneParse]
  simp only [Pure.spotHelpAloneParse]
  have h := routeLeadingWords_spec #["help"]
  simp at h
  exact h

prove_correct spotSetupHelpWord by
  velvet_vcgen [spotSetupHelpWord]
  simp only [Pure.spotSetupHelpWord]
  have h := routeLeadingWords_spec #["help", "mcp"]
  simp at h
  exact h

prove_correct spotVersion by
  velvet_vcgen [spotVersion]
  simp only [Pure.spotVersion]
  have h := routeParsed_spec #[] false true
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotVersionWithCommand by
  velvet_vcgen [spotVersionWithCommand]
  simp only [Pure.spotVersionWithCommand]
  have h := routeParsed_spec #["tool"] false true
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpNoCommand by
  velvet_vcgen [spotHelpNoCommand]
  simp only [Pure.spotHelpNoCommand]
  have h := routeParsed_spec #[] true false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotNameACommand by
  velvet_vcgen [spotNameACommand]
  simp only [Pure.spotNameACommand]
  have h := routeParsed_spec #[] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotToolNotFirst by
  velvet_vcgen [spotToolNotFirst]
  simp only [Pure.spotToolNotFirst]
  have h := routeParsed_spec #["tool"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotToolHelpWords by
  velvet_vcgen [spotToolHelpWords]
  simp only [Pure.spotToolHelpWords]
  have h := routeParsed_spec #["tool", "verus"] true false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotMcpHelpAlone by
  velvet_vcgen [spotMcpHelpAlone]
  simp only [Pure.spotMcpHelpAlone]
  have h := routeParsed_spec #["mcp"] true false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotMcpAlone by
  velvet_vcgen [spotMcpAlone]
  simp only [Pure.spotMcpAlone]
  have h := routeParsed_spec #["mcp"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotMcpOneWord by
  velvet_vcgen [spotMcpOneWord]
  simp only [Pure.spotMcpOneWord]
  have h := routeParsed_spec #["mcp", "a"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUpdateAlone by
  velvet_vcgen [spotUpdateAlone]
  simp only [Pure.spotUpdateAlone]
  have h := routeParsed_spec #["update"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUpdateHelp by
  velvet_vcgen [spotUpdateHelp]
  simp only [Pure.spotUpdateHelp]
  have h := routeParsed_spec #["update"] true false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpUpdate by
  velvet_vcgen [spotHelpUpdate]
  simp only [Pure.spotHelpUpdate]
  have h := routeParsed_spec #["help", "update"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUpdateWords by
  velvet_vcgen [spotUpdateWords]
  simp only [Pure.spotUpdateWords]
  have h := routeParsed_spec #["update", "now", "please"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpAlone by
  velvet_vcgen [spotHelpAlone]
  simp only [Pure.spotHelpAlone]
  have h := routeParsed_spec #["help"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotSetupHelpOnly by
  velvet_vcgen [spotSetupHelpOnly]
  simp only [Pure.spotSetupHelpOnly]
  have h := routeParsed_spec #["setup"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUninstallHelpOnly by
  velvet_vcgen [spotUninstallHelpOnly]
  simp only [Pure.spotUninstallHelpOnly]
  have h := routeParsed_spec #["uninstall"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotSetupTopicTool by
  velvet_vcgen [spotSetupTopicTool]
  simp only [Pure.spotSetupTopicTool]
  have h := routeParsed_spec #["setup", "tool"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUninstallTopicTool by
  velvet_vcgen [spotUninstallTopicTool]
  simp only [Pure.spotUninstallTopicTool]
  have h := routeParsed_spec #["uninstall", "tool"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpTopicTool by
  velvet_vcgen [spotHelpTopicTool]
  simp only [Pure.spotHelpTopicTool]
  have h := routeParsed_spec #["help", "tool"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotSetupTopicMcp by
  velvet_vcgen [spotSetupTopicMcp]
  simp only [Pure.spotSetupTopicMcp]
  have h := routeParsed_spec #["setup", "mcp"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUninstallTopicMcp by
  velvet_vcgen [spotUninstallTopicMcp]
  simp only [Pure.spotUninstallTopicMcp]
  have h := routeParsed_spec #["uninstall", "mcp"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpTopicHelp by
  velvet_vcgen [spotHelpTopicHelp]
  simp only [Pure.spotHelpTopicHelp]
  have h := routeParsed_spec #["help", "help"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpTopicSetup by
  velvet_vcgen [spotHelpTopicSetup]
  simp only [Pure.spotHelpTopicSetup]
  have h := routeParsed_spec #["help", "setup"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotSetupTopicUninstall by
  velvet_vcgen [spotSetupTopicUninstall]
  simp only [Pure.spotSetupTopicUninstall]
  have h := routeParsed_spec #["setup", "uninstall"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUninstallTopicHelp by
  velvet_vcgen [spotUninstallTopicHelp]
  simp only [Pure.spotUninstallTopicHelp]
  have h := routeParsed_spec #["uninstall", "help"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotSetupTopicUnknown by
  velvet_vcgen [spotSetupTopicUnknown]
  simp only [Pure.spotSetupTopicUnknown]
  have h := routeParsed_spec #["setup", "provision"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUninstallTopicUnknown by
  velvet_vcgen [spotUninstallTopicUnknown]
  simp only [Pure.spotUninstallTopicUnknown]
  have h := routeParsed_spec #["uninstall", "provision"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotHelpTwoTopics by
  velvet_vcgen [spotHelpTwoTopics]
  simp only [Pure.spotHelpTwoTopics]
  have h := routeParsed_spec #["help", "tool", "mcp"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotSetupTwoTopics by
  velvet_vcgen [spotSetupTwoTopics]
  simp only [Pure.spotSetupTwoTopics]
  have h := routeParsed_spec #["setup", "a", "b"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUninstallTwoTopics by
  velvet_vcgen [spotUninstallTwoTopics]
  simp only [Pure.spotUninstallTwoTopics]
  have h := routeParsed_spec #["uninstall", "a", "b"] false false
  simp [isCommandWord_spec] at h
  exact h

prove_correct spotUnknownWithVersion by
  velvet_vcgen [spotUnknownWithVersion]
  simp only [Pure.spotUnknownWithVersion]
  have h := routeParsed_spec #["provision"] false true
  simp [isCommandWord_spec] at h
  exact h
