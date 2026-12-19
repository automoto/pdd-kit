import «marks.def»

set_option velvet.semantics.termination "total"

prove_correct statusMarkOf by
  velvet_vcgen [statusMarkOf] with (expose_names; try finish)
  all_goals (unfold Pure.statusMarkOf; simp_all)

prove_correct milestoneShortName by
  velvet_vcgen [milestoneShortName] with (expose_names; try finish)
  all_goals (unfold Pure.milestoneShortName; rfl)

prove_correct milestoneLabel by
  velvet_vcgen [milestoneLabel] with (expose_names; try finish)
  all_goals (unfold Pure.milestoneLabel; rfl)
