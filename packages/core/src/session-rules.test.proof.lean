import «session-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotVerusThenBin by
  velvet_vcgen [spotVerusThenBin] with (expose_names; try finish)
  all_goals (simp only [Pure.spotVerusThenBin] at *; grind)

prove_correct spotBinOnly by
  velvet_vcgen [spotBinOnly] with (expose_names; try finish)
  all_goals (simp only [Pure.spotBinOnly] at *; grind)

prove_correct spotFolderWithoutVerusDropped by
  velvet_vcgen [spotFolderWithoutVerusDropped] with (expose_names; try finish)
  all_goals (simp only [Pure.spotFolderWithoutVerusDropped] at *; grind)

prove_correct spotVerusThenLscThenBin by
  velvet_vcgen [spotVerusThenLscThenBin] with (expose_names; try finish)
  all_goals (simp only [Pure.spotVerusThenLscThenBin] at *; grind)

prove_correct spotLscThenBin by
  velvet_vcgen [spotLscThenBin] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLscThenBin] at *; grind)

prove_correct spotZ3Named by
  velvet_vcgen [spotZ3Named] with (expose_names; try finish)
  all_goals (simp only [Pure.spotZ3Named] at *; grind)

prove_correct spotZ3KeepsExisting by
  velvet_vcgen [spotZ3KeepsExisting] with (expose_names; try finish)
  all_goals (simp only [Pure.spotZ3KeepsExisting] at *; grind)

prove_correct spotZ3Missing by
  velvet_vcgen [spotZ3Missing] with (expose_names; try finish)
  all_goals (simp only [Pure.spotZ3Missing] at *; grind)

prove_correct spotZ3WithoutVerus by
  velvet_vcgen [spotZ3WithoutVerus] with (expose_names; try finish)
  all_goals (simp only [Pure.spotZ3WithoutVerus] at *; grind)
