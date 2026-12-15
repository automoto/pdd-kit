import «install-summary.def»

set_option velvet.semantics.termination "total"

prove_correct installSummary by
  velvet_vcgen [installSummary] with (expose_names; try finish [Pure.installSummary])
  all_goals
    intro hn hsize
    simp only [Pure.installSummary, ite_eq_right hn, ite_eq_left hsize, String.append_assoc]
    rfl
