import «protocol-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the callee's contract alone: `negotiateVersion` and `insideFolder` are opaque here, and their
-- contracts are the facts the proofs use.

prove_correct spotSpokenVersion by
  velvet_vcgen [spotSpokenVersion] with (expose_names; try finish)
  exact (negotiateVersion_spec #["2025-11-25", "2025-06-18", "2024-11-05"] "2025-06-18" (by decide)).1
    ⟨1, by decide, by decide⟩

prove_correct spotUnknownVersion by
  velvet_vcgen [spotUnknownVersion] with (expose_names; try finish)
  have h := (negotiateVersion_spec #["2025-11-25", "2025-06-18", "2024-11-05"] "1999-01-01" (by decide)).2.1 (by decide)
  simp only [Pure.spotUnknownVersion, h]
  decide

prove_correct spotSingleVersion by
  velvet_vcgen [spotSingleVersion] with (expose_names; try finish)
  have h := (negotiateVersion_spec #["2025-11-25"] "2024-11-05" (by decide)).2.1 (by decide)
  simp only [Pure.spotSingleVersion, h]
  decide

prove_correct spotRootItself by
  velvet_vcgen [spotRootItself] with (expose_names; try finish)
  exact (insideFolder_spec "" false).2 (Or.inl rfl)

prove_correct spotBelowRoot by
  velvet_vcgen [spotBelowRoot] with (expose_names; try finish)
  exact (insideFolder_spec "src/cache.rs" false).2 (Or.inr (by decide))

prove_correct spotDotFolder by
  velvet_vcgen [spotDotFolder] with (expose_names; try finish)
  exact (insideFolder_spec ".github/workflows" false).2 (Or.inr (by decide))

prove_correct spotSibling by
  velvet_vcgen [spotSibling] with (expose_names; try finish)
  cases h : insideFolder "../other/src" false with
  | false => simp [Pure.spotSibling, h]
  | true =>
    have hin := (insideFolder_spec "../other/src" false).1 h
    revert hin
    decide

prove_correct spotParent by
  velvet_vcgen [spotParent] with (expose_names; try finish)
  cases h : insideFolder ".." false with
  | false => simp [Pure.spotParent, h]
  | true =>
    have hin := (insideFolder_spec ".." false).1 h
    revert hin
    decide

prove_correct spotDotDotName by
  velvet_vcgen [spotDotDotName] with (expose_names; try finish)
  exact (insideFolder_spec "..cache" false).2 (Or.inr (by decide))

prove_correct spotDotDotNameChild by
  velvet_vcgen [spotDotDotNameChild] with (expose_names; try finish)
  exact (insideFolder_spec "..cache/x" false).2 (Or.inr (by decide))

prove_correct spotDotDotNameWindowsChild by
  velvet_vcgen [spotDotDotNameWindowsChild] with (expose_names; try finish)
  exact (insideFolder_spec "..cache\\x" false).2 (Or.inr (by decide))

prove_correct spotParentChild by
  velvet_vcgen [spotParentChild] with (expose_names; try finish)
  cases h : insideFolder "../x" false with
  | false => simp [Pure.spotParentChild, h]
  | true =>
    have hin := (insideFolder_spec "../x" false).1 h
    revert hin
    decide

prove_correct spotParentWindowsChild by
  velvet_vcgen [spotParentWindowsChild] with (expose_names; try finish)
  cases h : insideFolder "..\\x" false with
  | false => simp [Pure.spotParentWindowsChild, h]
  | true =>
    have hin := (insideFolder_spec "..\\x" false).1 h
    revert hin
    decide

prove_correct spotOtherDrive by
  velvet_vcgen [spotOtherDrive] with (expose_names; try finish)
  cases h : insideFolder "D:\\work\\src" true with
  | false => simp [Pure.spotOtherDrive, h]
  | true =>
    have hin := (insideFolder_spec "D:\\work\\src" true).1 h
    revert hin
    decide
