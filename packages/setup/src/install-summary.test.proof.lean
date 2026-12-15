import «install-summary.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotNoAgents by
  velvet_vcgen [spotNoAgents] with finish [Pure.spotNoAgents]

prove_correct spotOneAgent by
  velvet_vcgen [spotOneAgent] with expose_names
  all_goals
    unfold Pure.spotOneAgent
    rw [(installSummary_spec "1.0.0" "Codex" #["restart Codex"]).2.1 (by decide) (by decide) (by decide)]
    simp

prove_correct spotNoActions by
  velvet_vcgen [spotNoActions] with finish [Pure.spotNoActions]

prove_correct spotTwoAgents by
  velvet_vcgen [spotTwoAgents] with expose_names
  all_goals
    unfold Pure.spotTwoAgents
    rw [(installSummary_spec "1.0.0" "Atomic and Claude Code" #["start a new Atomic session", "restart Claude Code"]).2.1 (by decide) (by decide) (by decide)]
    simp [String.intercalate_cons_cons]

prove_correct spotManyAgents by
  velvet_vcgen [spotManyAgents] with finish [Pure.spotManyAgents]
