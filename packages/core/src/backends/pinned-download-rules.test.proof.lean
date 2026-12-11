import «pinned-download-rules.test.def»

set_option velvet.semantics.termination "total"
-- The SPOTs compare and read the .NET runtime's 128-digit SHA-512 a character at a time.
set_option maxRecDepth 8192

/-- Each of the first `n` characters of `s` is a lowercase hex digit, read through isLowerHexDigit's contract. -/
theorem hex_of (s : String) (n : Nat)
    (hd : ∀ k : Nat, k < n → (JSString.slice s ↑k (↑k + 1)).length = 1 ∧
      ("0" ≤ JSString.slice s ↑k (↑k + 1) ∧ JSString.slice s ↑k (↑k + 1) ≤ "9" ∨
        "a" ≤ JSString.slice s ↑k (↑k + 1) ∧ JSString.slice s ↑k (↑k + 1) ≤ "f")) :
    ∀ k : Nat, k < n → isLowerHexDigit (JSString.slice s ↑k (↑k + 1)) = true :=
  fun k hk => (isLowerHexDigit_spec _).mpr (hd k hk)

/-- A character that isn't a lowercase hex digit, read through isLowerHexDigit's contract. -/
theorem not_hex (c : String) (h : ¬(c.length = 1 ∧ ("0" ≤ c ∧ c ≤ "9" ∨ "a" ≤ c ∧ c ≤ "f"))) : isLowerHexDigit c = false := by
  rw [Bool.eq_false_iff]; intro hc; exact h ((isLowerHexDigit_spec _).mp hc)

/-- With both digests the pinned ones, none is wrong. -/
theorem wrong_none (f p f5 p5 : String) (b : Bool) (h1 : f = p) (h2 : ¬b = true ∨ f5 = p5) :
    (wrongDigests f p f5 p5 b).size = 0 :=
  (wrongDigests_spec f p f5 p5 b).1.mpr ⟨h1, h2⟩

/-- With only the SHA-256 wrong, it alone is named. -/
theorem wrong_256 (f p f5 p5 : String) (b : Bool) (h1 : f ≠ p) (h2 : ¬b = true ∨ f5 = p5) :
    (wrongDigests f p f5 p5 b).size = 1 ∧ (wrongDigests f p f5 p5 b)[0]! = "sha256" := by
  obtain ⟨h0, hle, htwo, h256, -⟩ := wrongDigests_spec f p f5 p5 b
  have hn0 : (wrongDigests f p f5 p5 b).size ≠ 0 := fun h => h1 (h0.mp h).1
  have hn2 : (wrongDigests f p f5 p5 b).size ≠ 2 := fun h => by
    obtain ⟨-, hb, h5⟩ := htwo.mp h
    rcases h2 with h2 | h2
    · exact h2 hb
    · exact h5 h2
  exact ⟨by omega, h256 h1⟩

/-- With only a pinned SHA-512 wrong, it alone is named. -/
theorem wrong_512 (f p f5 p5 : String) (h1 : f = p) (h2 : f5 ≠ p5) :
    (wrongDigests f p f5 p5 true).size = 1 ∧ (wrongDigests f p f5 p5 true)[0]! = "sha512" := by
  obtain ⟨h0, hle, htwo, -, h512⟩ := wrongDigests_spec f p f5 p5 true
  have hn0 : (wrongDigests f p f5 p5 true).size ≠ 0 := fun h => by
    rcases ((h0.mp h).2) with h | h
    · exact h rfl
    · exact h2 h
  have hn2 : (wrongDigests f p f5 p5 true).size ≠ 2 := fun h => (htwo.mp h).1 h1
  have h1s : (wrongDigests f p f5 p5 true).size = 1 := by omega
  have := (h512 rfl h2).2
  rw [h1s] at this
  exact ⟨h1s, this⟩

/-- With both wrong, both are named, the SHA-256 first. -/
theorem wrong_both (f p f5 p5 : String) (h1 : f ≠ p) (h2 : f5 ≠ p5) :
    (wrongDigests f p f5 p5 true).size = 2 ∧ (wrongDigests f p f5 p5 true)[0]! = "sha256" ∧
      (wrongDigests f p f5 p5 true)[1]! = "sha512" := by
  obtain ⟨h0, hle, htwo, h256, h512⟩ := wrongDigests_spec f p f5 p5 true
  have h2s : (wrongDigests f p f5 p5 true).size = 2 := htwo.mpr ⟨h1, rfl, h2⟩
  have := (h512 rfl h2).2
  rw [h2s] at this
  exact ⟨h2s, h256 h1, this⟩

prove_correct spotPinRead by
  velvet_vcgen [spotPinRead] with finish [Pure.spotPinRead]

prove_correct spotUnreadNeverPin by
  velvet_vcgen [spotUnreadNeverPin] with finish [Pure.spotUnreadNeverPin]

prove_correct spotOtherSum by
  velvet_vcgen [spotOtherSum] with finish [Pure.spotOtherSum]

prove_correct spotCaseCounts by
  velvet_vcgen [spotCaseCounts] with finish [Pure.spotCaseCounts]

prove_correct spotJarDownload by
  velvet_vcgen [spotJarDownload] with finish [Pure.spotJarDownload]

prove_correct spotQuotedWords by
  velvet_vcgen [spotQuotedWords] with finish [Pure.spotQuotedWords]

prove_correct spotApalacheInstall by
  velvet_vcgen [spotApalacheInstall] with finish [Pure.spotApalacheInstall]

prove_correct spotJarInstall by
  velvet_vcgen [spotJarInstall] with finish [Pure.spotJarInstall]

prove_correct spotLowerHexDigit by
  velvet_vcgen [spotLowerHexDigit]
  unfold Pure.spotLowerHexDigit
  have h1 : isLowerHexDigit "f" = true := (isLowerHexDigit_spec _).mpr (by decide)
  have h2 : isLowerHexDigit "F" = false := not_hex _ (by decide)
  simp [h1, h2]

prove_correct spotSha512Pin by
  velvet_vcgen [spotSha512Pin]
  unfold Pure.spotSha512Pin
  exact (isPinnedSha512_spec _).mpr ⟨by decide, hex_of _ 128 (by decide)⟩

prove_correct spotSha512Shape by
  velvet_vcgen [spotSha512Shape]
  unfold Pure.spotSha512Shape
  simp only [decide_eq_false_iff_not, not_or, Bool.not_eq_true]
  constructor
  · rw [Bool.eq_false_iff]; intro h
    have := ((isPinnedSha512_spec _).mp h).2 127 (by decide)
    rw [not_hex _ (by decide)] at this
    exact absurd this (by decide)
  · rw [Bool.eq_false_iff]; intro h
    exact absurd ((isPinnedSha512_spec _).mp h).1 (by decide)

prove_correct spotRuntimeFetched by
  velvet_vcgen [spotRuntimeFetched]
  unfold Pure.spotRuntimeFetched
  exact (fetchTakesArguments_spec _ _ _ _ _).mpr
    ⟨by decide, by decide, by decide, hex_of _ 64 (by decide), Or.inr ⟨by decide, hex_of _ 128 (by decide)⟩⟩

prove_correct spotNoSha512Fetched by
  velvet_vcgen [spotNoSha512Fetched]
  unfold Pure.spotNoSha512Fetched
  exact (fetchTakesArguments_spec _ _ _ _ _).mpr ⟨by decide, by decide, by decide, hex_of _ 64 (by decide), Or.inl (by decide)⟩

prove_correct spotHttpNotFetched by
  velvet_vcgen [spotHttpNotFetched]
  unfold Pure.spotHttpNotFetched
  simp only [decide_eq_false_iff_not, not_or, Bool.not_eq_true]
  constructor <;> (rw [Bool.eq_false_iff]; intro h; exact absurd ((fetchTakesArguments_spec _ _ _ _ _).mp h).1 (by decide))

prove_correct spotNoFileNotFetched by
  velvet_vcgen [spotNoFileNotFetched]
  unfold Pure.spotNoFileNotFetched
  rw [Bool.eq_false_iff]; intro h
  exact ((fetchTakesArguments_spec _ _ _ _ _).mp h).2.1 rfl

prove_correct spotBadSha256NotFetched by
  velvet_vcgen [spotBadSha256NotFetched]
  unfold Pure.spotBadSha256NotFetched
  simp only [decide_eq_false_iff_not, not_or, Bool.not_eq_true]
  constructor
  · rw [Bool.eq_false_iff]; intro h
    exact absurd ((fetchTakesArguments_spec _ _ _ _ _).mp h).2.2.1 (by decide)
  · rw [Bool.eq_false_iff]; intro h
    have := ((fetchTakesArguments_spec _ _ _ _ _).mp h).2.2.2.1 2 (by decide)
    rw [not_hex _ (by decide)] at this
    exact absurd this (by decide)

prove_correct spotBadSha512NotFetched by
  velvet_vcgen [spotBadSha512NotFetched]
  unfold Pure.spotBadSha512NotFetched
  simp only [decide_eq_false_iff_not, not_or, Bool.not_eq_true]
  constructor <;>
  · rw [Bool.eq_false_iff]; intro h
    rcases ((fetchTakesArguments_spec _ _ _ _ _).mp h).2.2.2.2 with h5 | h5
    · exact h5 rfl
    · exact absurd h5.1 (by decide)

prove_correct spotBothDigestsPinned by
  velvet_vcgen [spotBothDigestsPinned]
  unfold Pure.spotBothDigestsPinned
  exact wrong_none _ _ _ _ _ rfl (Or.inr rfl)

prove_correct spotWrongSha256 by
  velvet_vcgen [spotWrongSha256]
  all_goals unfold Pure.spotWrongSha256
  · exact (wrong_256 _ _ _ _ _ (by decide) (Or.inr rfl)).1
  · exact (wrong_256 _ _ _ _ _ (by decide) (Or.inr rfl)).2

prove_correct spotWrongSha512 by
  velvet_vcgen [spotWrongSha512]
  all_goals unfold Pure.spotWrongSha512
  · exact (wrong_512 _ _ _ _ rfl (by decide)).1
  · exact (wrong_512 _ _ _ _ rfl (by decide)).2

prove_correct spotBothWrong by
  velvet_vcgen [spotBothWrong]
  all_goals unfold Pure.spotBothWrong
  · exact (wrong_both _ _ _ _ (by decide) (by decide)).1
  · exact (wrong_both _ _ _ _ (by decide) (by decide)).2.1
  · exact (wrong_both _ _ _ _ (by decide) (by decide)).2.2

prove_correct spotUnpinnedSha512 by
  velvet_vcgen [spotUnpinnedSha512]
  unfold Pure.spotUnpinnedSha512
  exact wrong_none _ _ _ _ _ rfl (Or.inl (by decide))

prove_correct spotDigestCaseCounts by
  velvet_vcgen [spotDigestCaseCounts]
  all_goals unfold Pure.spotDigestCaseCounts
  · exact (wrong_256 _ _ _ _ _ (by decide) (Or.inl (by decide))).1
  · exact (wrong_256 _ _ _ _ _ (by decide) (Or.inl (by decide))).2
