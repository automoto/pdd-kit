import «tool-manifest-rules.test.def»
import «tool-manifest-rules.test.spec»

set_option velvet.semantics.termination "total"

open ToolManifestSpots

prove_correct spotDailyToolsTag by
  velvet_vcgen [spotDailyToolsTag]
  simp only [Pure.spotDailyToolsTag]
  rw [isToolsTag_spec]
  exact ⟨by spot_decide, by spot_decide, by spot_decide, by spot_decide, forall_lt_of_all _ _ (by spot_decide)⟩

prove_correct spotRunToolsTag by
  velvet_vcgen [spotRunToolsTag]
  simp only [Pure.spotRunToolsTag]
  rw [isToolsTag_spec]
  exact ⟨by spot_decide, by spot_decide, by spot_decide, by spot_decide, forall_lt_of_all _ _ (by spot_decide)⟩

prove_correct spotTagDotWithoutRun by
  velvet_vcgen [spotTagDotWithoutRun]
  simp only [Pure.spotTagDotWithoutRun, Bool.eq_false_iff]
  rw [ne_eq, isToolsTag_spec]
  rintro ⟨_, _, _, h, _⟩
  revert h
  spot_decide

prove_correct spotTagOneDigitMonth by
  velvet_vcgen [spotTagOneDigitMonth]
  simp only [Pure.spotTagOneDigitMonth, Bool.eq_false_iff]
  rw [ne_eq, isToolsTag_spec]
  rintro ⟨_, _, h, _⟩
  revert h
  spot_decide

prove_correct spotTagTrailingLetter by
  velvet_vcgen [spotTagTrailingLetter]
  simp only [Pure.spotTagTrailingLetter, Bool.eq_false_iff]
  rw [ne_eq, isToolsTag_spec]
  rintro ⟨_, _, _, h, _⟩
  revert h
  spot_decide

prove_correct spotReleaseTagNotTools by
  velvet_vcgen [spotReleaseTagNotTools]
  simp only [Pure.spotReleaseTagNotTools, Bool.eq_false_iff]
  rw [ne_eq, isToolsTag_spec]
  rintro ⟨h, _⟩
  revert h
  spot_decide

prove_correct spotManifestCommit by
  velvet_vcgen [spotManifestCommit]
  simp only [Pure.spotManifestCommit]
  rw [isCommit_spec]
  exact ⟨by spot_decide, forall_lt_of_all _ _ (by spot_decide)⟩

prove_correct spotManifestCommitUpper by
  velvet_vcgen [spotManifestCommitUpper]
  simp only [Pure.spotManifestCommitUpper, Bool.eq_false_iff]
  rw [ne_eq, isCommit_spec]
  rintro ⟨_, h⟩
  have h0 := h 0 (by spot_decide)
  revert h0
  spot_decide

prove_correct spotManifestCommitShort by
  velvet_vcgen [spotManifestCommitShort]
  simp only [Pure.spotManifestCommitShort, Bool.eq_false_iff]
  rw [ne_eq, isCommit_spec]
  rintro ⟨h, _⟩
  revert h
  spot_decide

prove_correct spotUnlistedMissing by
  velvet_vcgen [spotUnlistedMissing]
  have hs := unlisted_spec #["lean 4 linux-x64", "lean 4 win32-x64", "pal 1 linux-x64"] #["lean 4 win32-x64"]
  have a := hs.2.1 0 (by spot_decide) (by spot_decide)
  have c := hs.2.1 2 (by spot_decide) (by spot_decide)
  have b : ¬(unlisted #["lean 4 linux-x64", "lean 4 win32-x64", "pal 1 linux-x64"] #["lean 4 win32-x64"]).contains "lean 4 win32-x64" = true := by
    intro h
    obtain ⟨j, hj, hx⟩ := (contains_iff_place _ _).mp h
    exact (hs.1 j hj).2 (by rw [hx]; spot_decide)
  simp only [Pure.spotUnlistedMissing] at *
  simp_all

prove_correct spotUnlistedOnce by
  velvet_vcgen [spotUnlistedOnce]
  have hs := unlisted_spec #["verus 1 linux-x64", "verus 1 linux-x64"] #[]
  have pos := size_pos_of_contains _ _ (hs.2.1 0 (by spot_decide) (by spot_decide))
  have le := size_le_one (unlisted #["verus 1 linux-x64", "verus 1 linux-x64"] #[]) "verus 1 linux-x64"
    (fun j hj => by
      have hm := (hs.1 j hj).1
      obtain ⟨k, hk, hx⟩ := (contains_iff_place _ _).mp hm
      have : k = 0 ∨ k = 1 := by simp at hk; omega
      rcases this with rfl | rfl <;> simpa using hx.symm)
    (fun h2 => hs.2.2.1 0 1 (by omega) (by omega))
  simp only [Pure.spotUnlistedOnce]
  omega

prove_correct spotUnlistedNone by
  velvet_vcgen [spotUnlistedNone]
  have h := (unlisted_spec #["tla2tools 1 (every platform)"] #["apalache 2 (every platform)", "tla2tools 1 (every platform)"]).2.2.2.1.mpr
    (by spot_decide)
  simp only [Pure.spotUnlistedNone, h]
  rfl

prove_correct spotAliasListedOnce by
  velvet_vcgen [spotAliasListedOnce]
  have hs := eachOnce_spec #["lean-4-win32-x64.zip", "lean-4-win32-x64.zip"]
  have pos := size_pos_of_contains _ _ (hs.1 0 (by spot_decide))
  have le := size_le_one (eachOnce #["lean-4-win32-x64.zip", "lean-4-win32-x64.zip"]) "lean-4-win32-x64.zip"
    (fun j hj => by
      obtain ⟨k, hk, hx⟩ := (contains_iff_place _ _).mp (hs.2.1 j hj)
      have : k = 0 ∨ k = 1 := by simp at hk; omega
      rcases this with rfl | rfl <;> simpa using hx.symm)
    (fun h2 => hs.2.2.1 0 1 (by omega) (by omega))
  simp only [Pure.spotAliasListedOnce]
  omega

prove_correct spotEveryArchiveListed by
  velvet_vcgen [spotEveryArchiveListed]
  have hs := eachOnce_spec #["lean-4-linux-x64.zip", "lean-4-win32-x64.zip"]
  have a := hs.1 0 (by spot_decide)
  have b := hs.1 1 (by spot_decide)
  simp only [Pure.spotEveryArchiveListed] at *
  simp_all

prove_correct spotPartsWhole by
  velvet_vcgen [spotPartsWhole]
  have hs := missingParts_spec #[2, 1, 3] 3
  have h0 : (missingParts #[2, 1, 3] 3).size = 0 := by
    by_contra hne
    obtain ⟨h1, h3, hn⟩ := hs.1 0 (by omega)
    have : (missingParts #[2, 1, 3] 3)[0]! = 1 ∨ (missingParts #[2, 1, 3] 3)[0]! = 2 ∨ (missingParts #[2, 1, 3] 3)[0]! = 3 := by omega
    rcases this with h | h | h <;> rw [h] at hn <;> exact hn (by spot_decide)
  simp only [Pure.spotPartsWhole, h0]
  rfl

prove_correct spotPartMissing by
  velvet_vcgen [spotPartMissing]
  have hs := missingParts_spec #[1, 3] 3
  have c := hs.2.1 2 (by omega) (by omega) (by spot_decide)
  have two : ∀ j, j < (missingParts #[1, 3] 3).size → (missingParts #[1, 3] 3)[j]! = 2 := by
    intro j hj
    obtain ⟨h1, h3, hn⟩ := hs.1 j hj
    have : (missingParts #[1, 3] 3)[j]! = 1 ∨ (missingParts #[1, 3] 3)[j]! = 2 ∨ (missingParts #[1, 3] 3)[j]! = 3 := by omega
    rcases this with h | h | h
    · rw [h] at hn; exact absurd (by spot_decide) hn
    · exact h
    · rw [h] at hn; exact absurd (by spot_decide) hn
  have le : (missingParts #[1, 3] 3).size ≤ 1 := by
    by_contra h
    have := hs.2.2.1 0 (by omega)
    rw [two 0 (by omega), two 1 (by omega)] at this
    omega
  have pos := size_pos_of_contains _ _ c
  simp only [Pure.spotPartMissing] at *
  simp_all
  omega

prove_correct spotPartPastCount by
  velvet_vcgen [spotPartPastCount]
  have hs := missingParts_spec #[1, 4] 2
  have c := hs.2.1 2 (by omega) (by omega) (by spot_decide)
  have two : ∀ j, j < (missingParts #[1, 4] 2).size → (missingParts #[1, 4] 2)[j]! = 2 := by
    intro j hj
    obtain ⟨h1, h2, hn⟩ := hs.1 j hj
    have : (missingParts #[1, 4] 2)[j]! = 1 ∨ (missingParts #[1, 4] 2)[j]! = 2 := by omega
    rcases this with h | h
    · rw [h] at hn; exact absurd (by spot_decide) hn
    · exact h
  have le : (missingParts #[1, 4] 2).size ≤ 1 := by
    by_contra h
    have := hs.2.2.1 0 (by omega)
    rw [two 0 (by omega), two 1 (by omega)] at this
    omega
  have pos := size_pos_of_contains _ _ c
  simp only [Pure.spotPartPastCount] at *
  simp_all
  omega

prove_correct spotPinnedSumMatches by
  velvet_vcgen [spotPinnedSumMatches]
  have hs := wrongSums_spec #["gmp-6.3.0.tar.xz"] #["aa"] #["gmp-6.3.0.tar.xz"] #["aa"]
  have h0 : (wrongSums #["gmp-6.3.0.tar.xz"] #["aa"] #["gmp-6.3.0.tar.xz"] #["aa"]).size = 0 := by
    by_contra hne
    obtain ⟨hlo, hw, _, h, hh, _, _, hd⟩ := hs.1 0 (by omega)
    have hw' : ((wrongSums #["gmp-6.3.0.tar.xz"] #["aa"] #["gmp-6.3.0.tar.xz"] #["aa"])[0]!).toNat = 0 := by
      simp at hw; omega
    have hh' : h = 0 := by simp at hh; omega
    rw [hw', hh'] at hd
    exact hd (by spot_decide)
  simp only [Pure.spotPinnedSumMatches, h0]
  rfl

prove_correct spotPinnedSumDiffers by
  velvet_vcgen [spotPinnedSumDiffers]
  have hs := wrongSums_spec #["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"] #["bb", "aa"] #["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"] #["ab", "bb"]
  have c := hs.2.1 1 0 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have one : ∀ j, j < (wrongSums #["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"] #["bb", "aa"] #["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"] #["ab", "bb"]).size →
      (wrongSums #["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"] #["bb", "aa"] #["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"] #["ab", "bb"])[j]! = 1 := by
    intro j hj
    obtain ⟨hlo, hw, _, h, hh, _, hf, hd⟩ := hs.1 j hj
    simp at hw hh
    have hv : (wrongSums #["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"] #["bb", "aa"] #["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"] #["ab", "bb"])[j]! = 0 ∨
        (wrongSums #["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"] #["bb", "aa"] #["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"] #["ab", "bb"])[j]! = 1 := by omega
    rcases hv with hv | hv
    · rw [hv] at hf hd
      have : h = 0 ∨ h = 1 := by omega
      rcases this with rfl | rfl
      · exact absurd hf (by spot_decide)
      · exact absurd hd (by spot_decide)
    · exact hv
  have le : (wrongSums #["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"] #["bb", "aa"] #["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"] #["ab", "bb"]).size ≤ 1 := by
    by_contra h
    have := hs.2.2.1 0 (by omega)
    rw [one 0 (by omega), one 1 (by omega)] at this
    omega
  have pos := size_pos_of_contains _ _ c
  simp only [Pure.spotPinnedSumDiffers] at *
  simp_all
  omega

prove_correct spotAbsentSourceNotWrong by
  velvet_vcgen [spotAbsentSourceNotWrong]
  have hs := wrongSums_spec #["gmp-6.3.0.tar.xz"] #["aa"] #["jre-sources.tar.gz"] #["ab"]
  have h0 : (wrongSums #["gmp-6.3.0.tar.xz"] #["aa"] #["jre-sources.tar.gz"] #["ab"]).size = 0 := by
    by_contra hne
    obtain ⟨hlo, hw, _, h, hh, _, hf, _⟩ := hs.1 0 (by omega)
    have hw' : ((wrongSums #["gmp-6.3.0.tar.xz"] #["aa"] #["jre-sources.tar.gz"] #["ab"])[0]!).toNat = 0 := by
      simp at hw; omega
    have hh' : h = 0 := by simp at hh; omega
    rw [hw', hh'] at hf
    exact absurd hf (by spot_decide)
  simp only [Pure.spotAbsentSourceNotWrong, h0]
  rfl

prove_correct spotSumsReadInStep by
  velvet_vcgen [spotSumsReadInStep]
  -- A place the result names needs a name and a SHA-256 on both sides at once, and none of these four has both.
  have none : ∀ (wf ws hf hs : Array String), (∀ p h, p < wf.size → p < ws.size → h < hf.size → h < hs.size → False) →
      (wrongSums wf ws hf hs).size = 0 := by
    intro wf ws hf hs hno
    by_contra hne
    obtain ⟨hlo, hw, hw2, h, hh, hs', _, _⟩ := (wrongSums_spec wf ws hf hs).1 0 (by omega)
    have e := Int.toNat_of_nonneg hlo
    exact hno ((wrongSums wf ws hf hs)[0]!).toNat h (by omega) (by omega) hh hs'
  have a := none #["gmp-6.3.0.tar.xz"] #["aa"] #["gmp-6.3.0.tar.xz"] #[] (fun _ _ _ _ _ h => by simp at h)
  have b := none #[""] #["aa"] #[] #["ab"] (fun _ _ _ _ h _ => by simp at h)
  have c := none #[] #["aa"] #[""] #["ab"] (fun _ _ h _ _ _ => by simp at h)
  have d := none #[""] #[] #[""] #["ab"] (fun _ _ _ h _ _ => by simp at h)
  simp only [Pure.spotSumsReadInStep, a, b, c, d]
  rfl
