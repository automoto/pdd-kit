import «verifier-selection-rules.test.def»

set_option velvet.semantics.termination "total"

private theorem selectedOne (pin : ArchivePin) (tool version platform : String) (platforms : Array String)
    (h : platform ∈ platforms ∧ pin.tool = tool ∧ pin.version = version ∧ (pin.platform = platform ∨ pin.platform = "")) :
    selectVerifierPins #[pin] tool version platform platforms = #[pin] := by
  obtain ⟨bound, sound, complete⟩ := selectVerifierPins_spec #[pin] tool version platform platforms
  have hm := complete 0 (by simp) (Array.contains_iff_mem.mpr h.1) (by simpa using h.2.1) (by simpa using h.2.2.1) (by simpa using h.2.2.2)
  have pos := Array.size_pos_of_mem (Array.contains_iff_mem.mp hm)
  simp at bound
  apply Array.ext
  · simpa using (show (selectVerifierPins #[pin] tool version platform platforms).size = 1 by omega)
  · intro i hi _
    have he := Array.mem_singleton.mp (Array.contains_iff_mem.mp (sound i hi).2.2.2.2)
    have : i = 0 := by omega
    rw [getElem!_pos (selectVerifierPins #[pin] tool version platform platforms) i hi] at he
    simpa [this] using he

private theorem selectedNone (pins : Array ArchivePin) (tool version platform : String) (platforms : Array String)
    (h : ∀ pin ∈ pins, platform ∈ platforms → pin.tool = tool → pin.version = version → pin.platform = platform ∨ pin.platform = "" → False) :
    (selectVerifierPins pins tool version platform platforms).size = 0 := by
  by_contra! nonempty
  obtain ⟨target, t, v, p, hm⟩ := (selectVerifierPins_spec pins tool version platform platforms).2.1 0 (by omega)
  exact h _ (Array.contains_iff_mem.mp hm) (Array.contains_iff_mem.mp target) t v p

prove_correct spotAliasPin by
  velvet_vcgen [spotAliasPin] with (try finish)
  all_goals unfold Pure.spotAliasPin; rw [selectedOne _ _ _ _ _ (by simp)]; rfl

prove_correct spotWrongAliasBuild by
  velvet_vcgen [spotWrongAliasBuild] with finish [Pure.spotWrongAliasBuild]

prove_correct spotNoImplicitTarget by
  velvet_vcgen [spotNoImplicitTarget] with (try finish [Pure.spotNoImplicitTarget])
  unfold Pure.spotNoImplicitTarget
  apply selectedNone
  simp

prove_correct spotPortablePin by
  velvet_vcgen [spotPortablePin] with (try finish)
  all_goals unfold Pure.spotPortablePin; rw [selectedOne _ _ _ _ _ (by simp)]; rfl

prove_correct spotUnsupportedPortable by
  velvet_vcgen [spotUnsupportedPortable] with (try finish [Pure.spotUnsupportedPortable])
  unfold Pure.spotUnsupportedPortable
  apply selectedNone
  simp

prove_correct spotCompletePair by
  velvet_vcgen [spotCompletePair] with finish [Pure.spotCompletePair]

prove_correct spotReversedPair by
  velvet_vcgen [spotReversedPair] with finish [Pure.spotReversedPair]

prove_correct spotTruncatedRelease by
  velvet_vcgen [spotTruncatedRelease] with finish [Pure.spotTruncatedRelease]

prove_correct spotAliasRecords by
  velvet_vcgen [spotAliasRecords] with finish [Pure.spotAliasRecords]

prove_correct spotArchiveFiles by
  velvet_vcgen [spotArchiveFiles] with (try finish)
  all_goals unfold Pure.spotArchiveFiles
  · exact (verifierFiles_spec _ _).1
  · exact ((verifierFiles_spec _ _).2 0 (by decide) (by rw [(verifierFiles_spec _ _).1]; decide)).1
  · exact ((verifierFiles_spec _ _).2 0 (by decide) (by rw [(verifierFiles_spec _ _).1]; decide)).2.1
  · exact ((verifierFiles_spec _ _).2 1 (by decide) (by rw [(verifierFiles_spec _ _).1]; decide)).1
  · exact ((verifierFiles_spec _ _).2 1 (by decide) (by rw [(verifierFiles_spec _ _).1]; decide)).2.1
