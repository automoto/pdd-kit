import «source-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isLetterOrDigit by
  velvet_vcgen [isLetterOrDigit] with finish [Pure.isLetterOrDigit]

prove_correct isFolderChar by
  velvet_vcgen [isFolderChar] with finish [Pure.isFolderChar]

prove_correct allFolderChars by
  velvet_vcgen [allFolderChars] with finish [Pure.isFolderChar]

prove_correct isFolderName by
  velvet_vcgen [isFolderName] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
    rw [ensures_1_1]
    constructor
    · intro hall
      exact ⟨by omega, by simpa [Pure.isLetterOrDigit] using ensures_1.mp if_cond_1.1, hall, if_cond_1.2⟩
    · rintro ⟨_, _, hall, _⟩
      exact hall
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1 ⊢
    constructor
    · intro h
      exact absurd h if_cond_1
    · rintro ⟨_, ha, _, hn⟩
      exact absurd ⟨ensures_1.mpr (by simpa [Pure.isLetterOrDigit] using ha), hn⟩ if_cond_1

prove_correct isLowerHexDigit by
  velvet_vcgen [isLowerHexDigit] with finish [Pure.isLowerHexDigit]

prove_correct allLowerHexDigits by
  velvet_vcgen [allLowerHexDigits] with finish [Pure.isLowerHexDigit]

prove_correct isFullCommit by
  velvet_vcgen [isFullCommit] with (expose_names; try finish)

prove_correct isPinnedCheckout by
  velvet_vcgen [isPinnedCheckout] with (expose_names; try finish)

prove_correct isLinkEntry by
  velvet_vcgen [isLinkEntry] with finish [Pure.isLinkEntry]
