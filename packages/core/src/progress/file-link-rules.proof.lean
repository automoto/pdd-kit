import «file-link-rules.def»

set_option velvet.semantics.termination "total"

prove_correct readableType by
  velvet_vcgen [readableType] with (expose_names; try finish)
  all_goals (unfold Pure.readableType at *; simp only [decide_eq_true_eq] at *)
  all_goals (rintro (h|h|h|h|h|h|h|h|h|h|h|h|h|h|h|h|h|h|h|h|h) <;> subst h <;> decide)

prove_correct linkKind by
  velvet_vcgen [linkKind] with (expose_names; try finish)
  all_goals (unfold Pure.linkKind; cases canOpen <;> cases remote <;> cases inside <;> cases plain <;> cases folder <;> cases readable <;> simp_all <;> split_ifs <;> simp_all)
