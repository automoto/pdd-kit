import «release-rules.def»
import «release-rules.spec»

set_option velvet.semantics.termination "total"

open ReleaseRules

prove_correct baseNameOf by
  velvet_vcgen [baseNameOf] with finish

prove_correct shippedPath by
  velvet_vcgen [shippedPath] with (expose_names; try finish)
  all_goals (rw [Pure.shippedPath]; split_ifs <;> simp_all)

prove_correct mentionedMarkersIn by
  velvet_vcgen [mentionedMarkersIn] with finish

prove_correct isNativeModuleName by
  velvet_vcgen [isNativeModuleName] with finish

prove_correct isNativeModule by
  velvet_vcgen [isNativeModule] with finish

prove_correct sameEntry by
  velvet_vcgen [sameEntry] with finish

prove_correct moduleCount by
  velvet_vcgen [moduleCount] with finish

prove_correct holdsName by
  velvet_vcgen [holdsName] with (expose_names; try finish)

prove_correct holdsEntry by
  velvet_vcgen [holdsEntry] with (expose_names; try finish)
  · by_cases hk : k < entries.size
    · have hm : Pure.sameEntry entries[k]! entry = true := by
        simp only [hk, decide_true, Bool.true_and, Bool.not_eq_eq_eq_not] at h_done_with
        simp only [Pure.sameEntry]
        simpa using h_done_with
      apply propext
      exact ⟨fun _ => ⟨k, hk, hm⟩, fun _ => by simp [hk]⟩
    · apply propext
      constructor
      · intro h; simp [hk] at h
      · rintro ⟨j, hj, hs⟩
        exact absurd hs (invariant_2 j (by omega))
  · intro j hj
    by_cases hjk : j < k
    · exact invariant_2 j hjk
    · have hjk' : j = k := by omega
      subst hjk'
      simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
      simp only [Pure.sameEntry]
      simpa using h_loop.2

prove_correct isShippableEntry by
  velvet_vcgen [isShippableEntry] with finish

prove_correct countModules by
  velvet_vcgen [countModules] with (expose_names; try finish)
  · rw [moduleCount_zero]
  · rw [moduleCount_succ _ _ h_loop, ← invariant_2, ← ensures_1, if_cond]; simp
  · rw [moduleCount_succ _ _ h_loop, ← invariant_2, ← ensures_1]; simp [if_cond]

prove_correct ownDifferences by
  velvet_vcgen [ownDifferences] with (expose_names; try finish)
  all_goals
    rw [Array.size_push]
    constructor
    · intro h; omega
    · rintro ⟨_, hall⟩
      have hs := hall i (by omega)
      simp only [Pure.isShippableEntry] at hs
      simp_all

prove_correct holdsModuleNamed by
  velvet_vcgen [holdsModuleNamed] with (expose_names; try finish)
  · apply propext
    constructor
    · intro h; simp at h
    · rintro ⟨j, _, hm, hn⟩
      simp only [Pure.isNativeModule] at hm
      simp only [Bool.not_eq_true'] at if_cond
      rw [hn, ← ensures_1, if_cond] at hm
      simp at hm
  · have hname : Pure.isNativeModuleName name = true := by
      simp only [Bool.not_eq_true', Bool.not_eq_false] at if_cond
      rw [← ensures_1]; simpa using if_cond
    by_cases hk : k < entries.size
    · have hm : entries[k]!.kind = EntryKind.file ∧ entries[k]!.name = name := by
        simp only [hk, decide_true, Bool.true_and, Bool.not_eq_eq_eq_not] at h_done_with
        simpa using h_done_with
      apply propext
      refine ⟨fun _ => ⟨k, hk, ?_, hm.2⟩, fun _ => by simp [hk]⟩
      simp only [Pure.isNativeModule, hm.1, hm.2, hname]; decide
    · apply propext
      constructor
      · intro h; simp [hk] at h
      · rintro ⟨j, hj, hm, hn⟩
        simp only [Pure.isNativeModule, decide_eq_true_eq] at hm
        exact (invariant_2 j (by omega) ⟨hm.2, hn⟩).elim

prove_correct sharedModules by
  velvet_vcgen [sharedModules] with (expose_names; try finish)

prove_correct sameBytesAs by
  velvet_vcgen [sameBytesAs] with (expose_names; try finish)

prove_correct sameBytesModules by
  velvet_vcgen [sameBytesModules] with (expose_names; try finish)

prove_correct unmatchedEntries by
  velvet_vcgen [unmatchedEntries] with (expose_names; try finish)

prove_correct absentEntries by
  velvet_vcgen [absentEntries] with (expose_names; try finish)

set_option maxHeartbeats 4000000 in
prove_correct archiveDifferences by
  velvet_vcgen [archiveDifferences] with (expose_names; try finish)
  · intro h j hj hmod
    simp only [Array.size_append] at h
    have h6 : a_6.size = 0 := by omega
    have h5 : a_5.size = 0 := by omega
    obtain ⟨i, hi, hn⟩ := ensures_1_5.mp h6 j hj hmod
    have hmodA : ¬ Pure.isNativeModuleName a[i]!.name = true := by rw [hn]; exact hmod
    obtain ⟨j', hj', hs'⟩ := ensures_1_4.mp h5 i hi hmodA
    simp only [Pure.sameEntry, decide_eq_true_eq] at hs'
    have hname : b[j']!.name = b[j]!.name := by rw [hs'.1, hn]
    have hjj : j' = j := by
      by_contra hne
      rcases Nat.lt_or_gt_of_ne hne with hlt | hlt
      · exact require_2 j' j hlt hj hname
      · exact require_2 j j' hlt hj' hname.symm
    subst hjj
    refine ⟨i, hi, ?_⟩
    simp only [Pure.sameEntry, decide_eq_true_eq]
    exact ⟨hs'.1.symm, hs'.2.1.symm, hs'.2.2.1.symm, hs'.2.2.2.symm⟩
  · intro h i j hi hj hma hmb
    simp only [Array.size_append] at h
    have h3 : a_3.size = 0 := by omega
    have h4 : a_4.size = 0 := by omega
    have hne := ensures_1_2.mp h3 i j hi hj hma hmb
    exact ⟨hne, ensures_1_3.mp h4 i j hi hj hma hmb hne⟩
  · intro c1 c2 c3 c4 c5 c6 c7
    have h1 : a_1.size = 0 := ensures_1.mpr ⟨c3, c5⟩
    have h2 : a_2.size = 0 := ensures_1_1.mpr ⟨c4, c6⟩
    have h3 : a_3.size = 0 := ensures_1_2.mpr (fun i j hi hj ha hb => (c7 i j hi hj ha hb).1)
    have h4 : a_4.size = 0 := ensures_1_3.mpr (fun i j hi hj ha hb _ => (c7 i j hi hj ha hb).2)
    have h5 : a_5.size = 0 := ensures_1_4.mpr c1
    have h6 : a_6.size = 0 := ensures_1_5.mpr (fun j hj hm => by
      obtain ⟨i, hi, hs⟩ := c2 j hj hm
      simp only [Pure.sameEntry, decide_eq_true_eq] at hs
      exact ⟨i, hi, hs.1⟩)
    simp only [Array.size_append]
    omega

prove_correct allDigitsTo by
  velvet_vcgen [allDigitsTo] with finish

prove_correct isVersionNumber by
  velvet_vcgen [isVersionNumber] with finish

prove_correct identifiersFrom by
  velvet_vcgen [identifiersFrom] with finish

prove_correct isReleaseVersion by
  velvet_vcgen [isReleaseVersion] with finish

prove_correct isReleaseTag by
  velvet_vcgen [isReleaseTag] with (expose_names; try finish)
  all_goals simp [Pure.isReleaseTag]

prove_correct releaseTagOf by
  velvet_vcgen [releaseTagOf] with (expose_names; try finish)
  all_goals simp only [Pure.isReleaseTag, Pure.releaseTagOf]
  exact decide_eq_true_eq

prove_correct isPrerelease by
  velvet_vcgen [isPrerelease] with (expose_names; try finish)
  all_goals simp [Pure.isPrerelease]

prove_correct spotFile by
  velvet_vcgen [spotFile] with finish

prove_correct spotModule by
  velvet_vcgen [spotModule] with finish

prove_correct spotEntry by
  velvet_vcgen [spotEntry] with finish

prove_correct spotOwnModulesEqual by
  velvet_vcgen [spotOwnModulesEqual] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_true_eq]
    apply ensures_6
    all_goals subst_vars
    all_goals first
      | decide
      | (intro i j hi hj; revert j; revert i; decide)
      | simp (config := { decide := true }) [Pure.moduleCount]

prove_correct spotBytesDiffer by
  velvet_vcgen [spotBytesDiffer] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_1_4 h) ?_; subst_vars; decide)

prove_correct spotModeDiffers by
  velvet_vcgen [spotModeDiffers] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_1_3 h) ?_; subst_vars; decide)

prove_correct spotLinkForFile by
  velvet_vcgen [spotLinkForFile] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_1_4 h) ?_; subst_vars; decide)

prove_correct spotExtraFile by
  velvet_vcgen [spotExtraFile] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_2 h) ?_; subst_vars; decide)

prove_correct spotCopiedModule by
  velvet_vcgen [spotCopiedModule] with (expose_names; try finish)
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (have hm := ensures_5 h 0 0; subst_vars; exact absurd (hm (by decide) (by decide) (by decide) (by decide)) (by decide))

prove_correct spotSameModule by
  velvet_vcgen [spotSameModule] with (expose_names; try finish)
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (have hm := ensures_5 h 0 0; subst_vars; exact absurd (hm (by decide) (by decide) (by decide) (by decide)) (by decide))

prove_correct spotTwoModules by
  velvet_vcgen [spotTwoModules] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_3 h) ?_; subst_vars; simp (config := { decide := true }) [Pure.moduleCount])

prove_correct spotLinkedModule by
  velvet_vcgen [spotLinkedModule] with (expose_names; try finish)
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_4 h) ?_; subst_vars; decide)

prove_correct spotPipeInBoth by
  velvet_vcgen [spotPipeInBoth] with (expose_names; try finish)
  all_goals (try (intro i j hij hj; subst_vars; revert hij; revert i; revert hj; revert j; decide))
  all_goals
    try simp only [decide_eq_false_iff_not]
    intro h
    (refine absurd (ensures_4 h) ?_; subst_vars; decide)

prove_correct spotGrammarSourceLeftOut by
  velvet_vcgen [spotGrammarSourceLeftOut] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.baseNameOf])

prove_correct spotGrammarLicenseShips by
  velvet_vcgen [spotGrammarLicenseShips] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.baseNameOf])

prove_correct spotLicenseFolderLeftOut by
  velvet_vcgen [spotLicenseFolderLeftOut] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.baseNameOf])

prove_correct spotOtherFileShips by
  velvet_vcgen [spotOtherFileShips] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }))

prove_correct spotOneMarkerCount by
  velvet_vcgen [spotOneMarkerCount] with (expose_names; try finish)
  all_goals
    have h1 : JSString.indexOf ("run gh-release-" ++ "shim first") ("gh-release-" ++ "shim") ≥ 0 := by decide
    have h2 : ¬ JSString.indexOf ("run gh-release-" ++ "shim first") ("PDD_KIT_RELEASE_" ++ "TEST") ≥ 0 := by decide
    simp only [h1, h2, ↓reduceIte] at ensures_1
    simp_all

prove_correct spotOneMarkerName by
  velvet_vcgen [spotOneMarkerName] with (expose_names; try finish)
  all_goals
    have h1 : JSString.indexOf ("run gh-release-" ++ "shim first") ("gh-release-" ++ "shim") ≥ 0 := by decide
    have h2 : ¬ JSString.indexOf ("run gh-release-" ++ "shim first") ("PDD_KIT_RELEASE_" ++ "TEST") ≥ 0 := by decide
    have e0 := ensures_2 h1
    simp only [h1, h2, ↓reduceIte] at ensures_1
    simp_all

prove_correct spotBothMarkersCount by
  velvet_vcgen [spotBothMarkersCount] with (expose_names; try finish)
  all_goals
    have h1 : JSString.indexOf ("PDD_KIT_RELEASE_" ++ "TEST=1 gh-release-" ++ "shim PDD_KIT_RELEASE_" ++ "TEST") ("gh-release-" ++ "shim") ≥ 0 := by decide
    have h2 : JSString.indexOf ("PDD_KIT_RELEASE_" ++ "TEST=1 gh-release-" ++ "shim PDD_KIT_RELEASE_" ++ "TEST") ("PDD_KIT_RELEASE_" ++ "TEST") ≥ 0 := by decide
    simp only [h1, h2, ↓reduceIte] at ensures_1
    simp_all

prove_correct spotBothMarkersFirst by
  velvet_vcgen [spotBothMarkersFirst] with (expose_names; try finish)
  all_goals
    have h1 : JSString.indexOf ("PDD_KIT_RELEASE_" ++ "TEST=1 gh-release-" ++ "shim PDD_KIT_RELEASE_" ++ "TEST") ("gh-release-" ++ "shim") ≥ 0 := by decide
    have h2 : JSString.indexOf ("PDD_KIT_RELEASE_" ++ "TEST=1 gh-release-" ++ "shim PDD_KIT_RELEASE_" ++ "TEST") ("PDD_KIT_RELEASE_" ++ "TEST") ≥ 0 := by decide
    have e0 := ensures_2 h1
    simp only [h1, h2, ↓reduceIte] at ensures_1
    simp_all

prove_correct spotBothMarkersSecond by
  velvet_vcgen [spotBothMarkersSecond] with (expose_names; try finish)
  all_goals
    have h1 : JSString.indexOf ("PDD_KIT_RELEASE_" ++ "TEST=1 gh-release-" ++ "shim PDD_KIT_RELEASE_" ++ "TEST") ("gh-release-" ++ "shim") ≥ 0 := by decide
    have h2 : JSString.indexOf ("PDD_KIT_RELEASE_" ++ "TEST=1 gh-release-" ++ "shim PDD_KIT_RELEASE_" ++ "TEST") ("PDD_KIT_RELEASE_" ++ "TEST") ≥ 0 := by decide
    have e1 := ensures_3 h2
    simp only [h1, h2, ↓reduceIte] at ensures_1
    simp_all

prove_correct spotStableTag by
  velvet_vcgen [spotStableTag] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo])

prove_correct spotPrereleaseTag by
  velvet_vcgen [spotPrereleaseTag] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo, Pure.identifiersFrom])

prove_correct spotTagWithV by
  velvet_vcgen [spotTagWithV] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo])

prove_correct spotPlaceholderTag by
  velvet_vcgen [spotPlaceholderTag] with finish

prove_correct spotLeadingZero by
  velvet_vcgen [spotLeadingZero] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo])

prove_correct spotTwoParts by
  velvet_vcgen [spotTwoParts] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }))

prove_correct spotDashInPrerelease by
  velvet_vcgen [spotDashInPrerelease] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo, Pure.identifiersFrom])

prove_correct spotEmptyIdentifier by
  velvet_vcgen [spotEmptyIdentifier] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo, Pure.identifiersFrom])

prove_correct spotBuildMetadata by
  velvet_vcgen [spotBuildMetadata] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }) [Pure.isReleaseVersion, Pure.isVersionNumber, Pure.allDigitsTo])

prove_correct spotPrereleaseTagOf by
  velvet_vcgen [spotPrereleaseTagOf] with (expose_names; try finish)

prove_correct spotPrereleaseFlag by
  velvet_vcgen [spotPrereleaseFlag] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }))

prove_correct spotStableFlag by
  velvet_vcgen [spotStableFlag] with (expose_names; try finish)
  all_goals (cases a <;> simp_all (config := { decide := true }))
