import «verifier-selection-rules.def»

set_option velvet.semantics.termination "total"

theorem selectVerifierPins_order (left right : Array ArchivePin) (pin : ArchivePin)
    (tool version platform : String) (platforms : Array String) :
    Pure.selectVerifierPins (left ++ #[pin] ++ right) tool version platform platforms =
      Pure.selectVerifierPins left tool version platform platforms ++
      (if platform ∈ platforms ∧ pin.tool = tool ∧ pin.version = version ∧ (pin.platform = platform ∨ pin.platform = "")
       then #[pin] else #[]) ++ Pure.selectVerifierPins right tool version platform platforms := by
  by_cases h : platform ∈ platforms
  · simp only [Pure.selectVerifierPins, Array.contains_iff_mem, h, not_true_eq_false, ↓reduceIte, true_and]
    rw [Array.filter_append (by simp), Array.append_singleton, Array.filter_push]
    simp only [decide_eq_true_eq]
    split <;> simp
  · simp [Pure.selectVerifierPins, h]

prove_correct selectVerifierPins by
  velvet_vcgen [selectVerifierPins] with (expose_names; try finish [Pure.selectVerifierPins])
  unfold Pure.selectVerifierPins
  split
  · simp
  · intro k hk
    have hm := Array.getElem_mem hk
    obtain ⟨mem, cond⟩ := Array.mem_filter.mp hm
    simp only [decide_eq_true_eq] at cond
    simp only [getElem!_pos (Array.filter _ pins) k hk]
    exact ⟨by simp_all, cond.1, cond.2.1, cond.2.2, Array.contains_iff_mem.mpr mem⟩

prove_correct completeVerifierParts by
  velvet_vcgen [completeVerifierParts] with (expose_names; try finish)

prove_correct matchingVerifierBuilds by
  velvet_vcgen [matchingVerifierBuilds] with (expose_names; try finish)

prove_correct verifierFiles by
  velvet_vcgen [verifierFiles] with (expose_names; try finish [Pure.verifierFiles])
