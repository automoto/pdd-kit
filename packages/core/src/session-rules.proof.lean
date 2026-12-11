import «session-rules.def»

set_option velvet.semantics.termination "total"

prove_correct sessionFolders by
  velvet_vcgen [sessionFolders] with (expose_names; try finish)
  all_goals (cases hasVerus <;> cases hasLsc <;> simp [Pure.sessionFolders] at *)

prove_correct verusZ3Setting by
  velvet_vcgen [verusZ3Setting] with (expose_names; try finish)
  all_goals (simp only [Pure.verusZ3Setting] at *; grind)
