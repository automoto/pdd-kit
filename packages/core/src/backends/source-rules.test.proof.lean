import «source-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotLetterAfterNine by
  velvet_vcgen [spotLetterAfterNine]
  unfold Pure.spotLetterAfterNine
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLetterOrDigit_spec _).mp h) (by decide)

prove_correct spotLetterTwoChars by
  velvet_vcgen [spotLetterTwoChars]
  unfold Pure.spotLetterTwoChars
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLetterOrDigit_spec _).mp h) (by decide)

prove_correct spotLetterUpperA by
  velvet_vcgen [spotLetterUpperA]
  unfold Pure.spotLetterUpperA
  exact (isLetterOrDigit_spec _).mpr (by decide)

prove_correct spotLetterLowerZ by
  velvet_vcgen [spotLetterLowerZ]
  unfold Pure.spotLetterLowerZ
  exact (isLetterOrDigit_spec _).mpr (by decide)

prove_correct spotLetterUpperZ by
  velvet_vcgen [spotLetterUpperZ]
  unfold Pure.spotLetterUpperZ
  exact (isLetterOrDigit_spec _).mpr (by decide)

prove_correct spotLetterDigitNine by
  velvet_vcgen [spotLetterDigitNine]
  unfold Pure.spotLetterDigitNine
  exact (isLetterOrDigit_spec _).mpr (by decide)

prove_correct spotFolderCharUnderscore by
  velvet_vcgen [spotFolderCharUnderscore]
  unfold Pure.spotFolderCharUnderscore
  exact (isFolderChar_spec _).mpr (by simp only [isLetterOrDigit_spec]; decide)

prove_correct spotFolderCharPlus by
  velvet_vcgen [spotFolderCharPlus]
  unfold Pure.spotFolderCharPlus
  exact (isFolderChar_spec _).mpr (by simp only [isLetterOrDigit_spec]; decide)

prove_correct spotFolderCharBackslash by
  velvet_vcgen [spotFolderCharBackslash]
  unfold Pure.spotFolderCharBackslash
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderChar_spec _).mp h) (by simp only [isLetterOrDigit_spec]; decide)

prove_correct spotAllFolderChars by
  velvet_vcgen [spotAllFolderChars]
  unfold Pure.spotAllFolderChars
  exact (allFolderChars_spec _).mpr (by simp only [isFolderChar_spec, isLetterOrDigit_spec]; decide)

prove_correct spotAllFolderCharsSlash by
  velvet_vcgen [spotAllFolderCharsSlash]
  unfold Pure.spotAllFolderCharsSlash
  exact Bool.eq_false_iff.mpr fun h => absurd ((allFolderChars_spec _).mp h) (by simp only [isFolderChar_spec, isLetterOrDigit_spec]; decide)

prove_correct spotFolderNameVersion by
  velvet_vcgen [spotFolderNameVersion]
  unfold Pure.spotFolderNameVersion
  exact (isFolderName_spec _).mpr (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNamePlus by
  velvet_vcgen [spotFolderNamePlus]
  unfold Pure.spotFolderNamePlus
  exact (isFolderName_spec _).mpr (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameUpperStart by
  velvet_vcgen [spotFolderNameUpperStart]
  unfold Pure.spotFolderNameUpperStart
  exact (isFolderName_spec _).mpr (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameDigitStart by
  velvet_vcgen [spotFolderNameDigitStart]
  unfold Pure.spotFolderNameDigitStart
  exact (isFolderName_spec _).mpr (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameUnderscore by
  velvet_vcgen [spotFolderNameUnderscore]
  unfold Pure.spotFolderNameUnderscore
  exact (isFolderName_spec _).mpr (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameEmpty by
  velvet_vcgen [spotFolderNameEmpty]
  unfold Pure.spotFolderNameEmpty
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderName_spec _).mp h) (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameDotDot by
  velvet_vcgen [spotFolderNameDotDot]
  unfold Pure.spotFolderNameDotDot
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderName_spec _).mp h) (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameInnerDots by
  velvet_vcgen [spotFolderNameInnerDots]
  unfold Pure.spotFolderNameInnerDots
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderName_spec _).mp h) (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameHidden by
  velvet_vcgen [spotFolderNameHidden]
  unfold Pure.spotFolderNameHidden
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderName_spec _).mp h) (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNamePath by
  velvet_vcgen [spotFolderNamePath]
  unfold Pure.spotFolderNamePath
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderName_spec _).mp h) (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotFolderNameBackslash by
  velvet_vcgen [spotFolderNameBackslash]
  unfold Pure.spotFolderNameBackslash
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFolderName_spec _).mp h) (by simp only [isLetterOrDigit_spec, isFolderChar_spec]; decide)

prove_correct spotHexDigitF by
  velvet_vcgen [spotHexDigitF]
  unfold Pure.spotHexDigitF
  exact (isLowerHexDigit_spec _).mpr (by decide)

prove_correct spotHexDigitG by
  velvet_vcgen [spotHexDigitG]
  unfold Pure.spotHexDigitG
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLowerHexDigit_spec _).mp h) (by decide)

prove_correct spotHexDigitUpper by
  velvet_vcgen [spotHexDigitUpper]
  unfold Pure.spotHexDigitUpper
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLowerHexDigit_spec _).mp h) (by decide)

prove_correct spotAllHexDigits by
  velvet_vcgen [spotAllHexDigits]
  unfold Pure.spotAllHexDigits
  exact (allLowerHexDigits_spec _).mpr (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotFullCommit by
  velvet_vcgen [spotFullCommit]
  unfold Pure.spotFullCommit
  exact (isFullCommit_spec _).mpr (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotFullCommitShort by
  velvet_vcgen [spotFullCommitShort]
  unfold Pure.spotFullCommitShort
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFullCommit_spec _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotFullCommitLong by
  velvet_vcgen [spotFullCommitLong]
  unfold Pure.spotFullCommitLong
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFullCommit_spec _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotFullCommitUpper by
  velvet_vcgen [spotFullCommitUpper]
  unfold Pure.spotFullCommitUpper
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFullCommit_spec _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotFullCommitBranch by
  velvet_vcgen [spotFullCommitBranch]
  unfold Pure.spotFullCommitBranch
  exact Bool.eq_false_iff.mpr fun h => absurd ((isFullCommit_spec _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckout by
  velvet_vcgen [spotPinnedCheckout]
  unfold Pure.spotPinnedCheckout
  exact (isPinnedCheckout_spec _ _ _ _ _).mpr (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckoutOtherCommit by
  velvet_vcgen [spotPinnedCheckoutOtherCommit]
  unfold Pure.spotPinnedCheckoutOtherCommit
  exact Bool.eq_false_iff.mpr fun h => absurd ((isPinnedCheckout_spec _ _ _ _ _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckoutLong by
  velvet_vcgen [spotPinnedCheckoutLong]
  unfold Pure.spotPinnedCheckoutLong
  exact Bool.eq_false_iff.mpr fun h => absurd ((isPinnedCheckout_spec _ _ _ _ _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckoutUnpinned by
  velvet_vcgen [spotPinnedCheckoutUnpinned]
  unfold Pure.spotPinnedCheckoutUnpinned
  exact (isPinnedCheckout_spec _ _ _ _ _).mpr (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckoutBranch by
  velvet_vcgen [spotPinnedCheckoutBranch]
  unfold Pure.spotPinnedCheckoutBranch
  exact Bool.eq_false_iff.mpr fun h => absurd ((isPinnedCheckout_spec _ _ _ _ _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckoutFork by
  velvet_vcgen [spotPinnedCheckoutFork]
  unfold Pure.spotPinnedCheckoutFork
  exact Bool.eq_false_iff.mpr fun h => absurd ((isPinnedCheckout_spec _ _ _ _ _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotPinnedCheckoutNoOrigin by
  velvet_vcgen [spotPinnedCheckoutNoOrigin]
  unfold Pure.spotPinnedCheckoutNoOrigin
  exact Bool.eq_false_iff.mpr fun h => absurd ((isPinnedCheckout_spec _ _ _ _ _).mp h) (by simp only [isLowerHexDigit_spec]; decide)

prove_correct spotLinkEntry by
  velvet_vcgen [spotLinkEntry]
  unfold Pure.spotLinkEntry
  exact (isLinkEntry_spec _).mpr (by decide)

prove_correct spotLinkEntryFile by
  velvet_vcgen [spotLinkEntryFile]
  unfold Pure.spotLinkEntryFile
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLinkEntry_spec _).mp h) (by decide)

prove_correct spotLinkEntryTab by
  velvet_vcgen [spotLinkEntryTab]
  unfold Pure.spotLinkEntryTab
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLinkEntry_spec _).mp h) (by decide)

prove_correct spotLinkEntrySevenDigits by
  velvet_vcgen [spotLinkEntrySevenDigits]
  unfold Pure.spotLinkEntrySevenDigits
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLinkEntry_spec _).mp h) (by decide)

prove_correct spotLinkEntryEmpty by
  velvet_vcgen [spotLinkEntryEmpty]
  unfold Pure.spotLinkEntryEmpty
  exact Bool.eq_false_iff.mpr fun h => absurd ((isLinkEntry_spec _).mp h) (by decide)
