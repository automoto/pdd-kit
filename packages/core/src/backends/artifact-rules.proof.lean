import «artifact-rules.def»
import «artifact-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct isLowerHexDigit by
  velvet_vcgen [isLowerHexDigit] with finish [Pure.isLowerHexDigit]

prove_correct isPinnedSha256 by
  velvet_vcgen [isPinnedSha256] with (expose_names; try finish)
  · rw [Nat.forall_lt_succ_right]
    have hd : ¬Pure.isLowerHexDigit (JSString.slice s (↑i) (↑i + 1)) = true := by
      rw [ArtifactRules.isLowerHexDigit_iff, ← ensures_1]
      simpa using if_cond_1
    simp [hd]
  · rw [Nat.forall_lt_succ_right, ← invariant_2]
    have hd : Pure.isLowerHexDigit (JSString.slice s (↑i) (↑i + 1)) = true := by
      rw [ArtifactRules.isLowerHexDigit_iff, ← ensures_1]
      simpa using if_cond_1
    simp [hd]

prove_correct isArchiveUrl by
  velvet_vcgen [isArchiveUrl] with finish [Pure.isArchiveUrl]

prove_correct isAsciiLetter by
  velvet_vcgen [isAsciiLetter] with finish [Pure.isAsciiLetter]

prove_correct breaksAt by
  velvet_vcgen [breaksAt] with (expose_names; try finish)
  exact ArtifactRules.breaksAt_iff path k

prove_correct isInsidePath by
  velvet_vcgen [isInsidePath] with (expose_names; try finish)
  · have hl : Pure.isAsciiLetter (JSString.slice into 0 1) = true := by
      rw [ArtifactRules.isAsciiLetter_iff, ← ensures_1]
      simp only [Bool.and_eq_true] at if_cond_1
      exact if_cond_1.1
    simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
    simp [hl, if_cond_1.2]
  · have hl : Pure.isAsciiLetter (JSString.slice into 0 1) = a :=
      Bool.eq_iff_iff.mpr ((ArtifactRules.isAsciiLetter_iff _).trans ensures_1.symm)
    have hd : ¬(Pure.isAsciiLetter (JSString.slice into 0 1) = true ∧ JSString.slice into 1 2 = ":") := by
      rw [hl]; simpa using if_cond_1
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
    have hp : 0 < into.length := by omega
    simp only [hp, hd, not_false_eq_true, true_and]
    rw [invariant_2]
    constructor
    · intro h k hk
      exact h k (by have := h_done_with (invariant_2.mpr h); omega)
    · intro h k hk
      exact h k (by omega)
  · rw [Nat.forall_lt_succ_right]
    have hb : Pure.breaksAt into ↑i = true := by
      rw [ArtifactRules.breaksAt_iff, ← ensures_1_1]
      exact if_cond_2
    simp [hb]
  · rw [Nat.forall_lt_succ_right, ← invariant_2]
    have hb : ¬Pure.breaksAt into ↑i = true := by
      rw [ArtifactRules.breaksAt_iff, ← ensures_1_1]
      exact if_cond_2
    simp [hb]

prove_correct takesArguments by
  velvet_vcgen [takesArguments] with (expose_names; try finish)
  · have hu : Pure.isArchiveUrl url = true := by
      simpa [Pure.isArchiveUrl] using ensures_1.mp if_cond
    have hs := ensures_1_1.mp if_cond_1
    simp only [Bool.and_eq_true, decide_eq_true_eq, ensures_1_2]
    constructor
    · rintro ⟨⟨hp, hd, hb⟩, hf⟩
      exact ⟨hu, hs.1, hs.2, hp, hd, hb, hf⟩
    · rintro ⟨_, _, _, hp, hd, hb, hf⟩
      exact ⟨⟨hp, hd, hb⟩, hf⟩
  · have hu : ¬Pure.isArchiveUrl url = true := by
      simp only [Pure.isArchiveUrl, decide_eq_true_eq]
      rw [← ensures_1]
      exact if_cond
    constructor
    · intro h
      simp [if_cond] at h
    · rintro ⟨h, _⟩
      exact absurd h hu

prove_correct unpacks by
  velvet_vcgen [unpacks] with (expose_names; try finish)

prove_correct wayStep by
  velvet_vcgen [wayStep] with (expose_names; try finish)
  all_goals
    unfold Pure.wayStep
    cases found <;> cases isLink <;> cases isFolder <;> cases make <;> simp

prove_correct moveStep by
  velvet_vcgen [moveStep] with (expose_names; try finish)
  all_goals
    unfold Pure.moveStep
    cases thereFound <;> cases thereIsFolder <;> cases fromIsFolder <;> simp
