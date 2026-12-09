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
  exact (insideFolder_spec "src/cache.rs" false).2 (Or.inr ⟨by decide, by decide⟩)

prove_correct spotDotFolder by
  velvet_vcgen [spotDotFolder] with (expose_names; try finish)
  exact (insideFolder_spec ".github/workflows" false).2 (Or.inr ⟨by decide, by decide⟩)

prove_correct spotSibling by
  velvet_vcgen [spotSibling] with (expose_names; try finish)
  cases h : insideFolder "../other/src" false with
  | false => simp [Pure.spotSibling, h]
  | true =>
    rcases (insideFolder_spec "../other/src" false).1 h with e | ⟨_, n⟩
    · exact absurd e (by decide)
    · exact absurd n (by decide)

prove_correct spotParent by
  velvet_vcgen [spotParent] with (expose_names; try finish)
  cases h : insideFolder ".." false with
  | false => simp [Pure.spotParent, h]
  | true =>
    rcases (insideFolder_spec ".." false).1 h with e | ⟨_, n⟩
    · exact absurd e (by decide)
    · exact absurd n (by decide)

prove_correct spotDotDotName by
  velvet_vcgen [spotDotDotName] with (expose_names; try finish)
  cases h : insideFolder "..cache" false with
  | false => simp [Pure.spotDotDotName, h]
  | true =>
    rcases (insideFolder_spec "..cache" false).1 h with e | ⟨_, n⟩
    · exact absurd e (by decide)
    · exact absurd n (by decide)

prove_correct spotOtherDrive by
  velvet_vcgen [spotOtherDrive] with (expose_names; try finish)
  cases h : insideFolder "D:\\work\\src" true with
  | false => simp [Pure.spotOtherDrive, h]
  | true =>
    rcases (insideFolder_spec "D:\\work\\src" true).1 h with e | ⟨a, _⟩
    · exact absurd e (by decide)
    · exact absurd rfl a
