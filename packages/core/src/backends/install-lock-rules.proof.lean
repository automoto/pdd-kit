import «install-lock-rules.def»
import «install-lock-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct maxSession by
  velvet_vcgen [maxSession]
  simp [Pure.maxSession]

prove_correct isDigit by
  velvet_vcgen [isDigit] with finish

prove_correct isHexDigit by
  velvet_vcgen [isHexDigit] with finish

prove_correct jobNamePrefix by
  velvet_vcgen [jobNamePrefix]
  simp [Pure.jobNamePrefix]

prove_correct jobNameFrom by
  velvet_vcgen [jobNameFrom] with finish

prove_correct isJobName by
  velvet_vcgen [isJobName] with finish

prove_correct jobNameValid by
  velvet_vcgen [jobNameValid] with (expose_names; try finish)
  · subst ensures_1
    unfold Pure.isJobName Pure.jobNamePrefix
    simp [if_cond]
  · subst ensures_1
    left
    exact InstallLockRules.slice_prefix_length name _ 22 (by simpa using if_cond) InstallLockRules.jobNamePrefix_length
  · subst ensures_1
    have hpre : JSString.slice name 0 22 = "Local\\pdd-kit-install-" := by simpa using if_cond
    unfold Pure.isJobName Pure.jobNamePrefix
    by_cases hw : well = true
    · have hp : p = name.length := by
        simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
        rcases invariant_1 with h | h
        · have := h_done_with hw; omega
        · exact absurd hw h
      rw [← invariant_2 hw, InstallLockRules.jobNameFrom_end name p part count (by omega)]
      simp [hw, hpre]
    · have := invariant_3 hw
      simp_all
  · intro hw
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop if_cond_1
    rw [← invariant_2 hw, InstallLockRules.jobNameFrom_hex name p part count h_loop.2 (by rw [← ensures_1_1]; exact if_cond_1.1)]
    have hn : ¬(part = 2 ∧ count = 16) := fun h => by simp [h.1, h.2] at if_cond_1
    simp [hn]
  · intro hw
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond_2
    obtain ⟨⟨hd, hpart⟩, hcount⟩ := if_cond_2
    have hhex : Pure.isHexDigit (JSString.slice name (↑p) (↑p + 1)) = false := by rw [hd]; exact InstallLockRules.isHexDigit_dash
    rw [← invariant_2 hw, InstallLockRules.jobNameFrom_other name p part count h_loop.2 hhex]
    simp [hd, hpart, hcount]
  · intro _ hj
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    have hw := h_loop.1
    rw [← invariant_2 hw] at hj
    by_cases hh : Pure.isHexDigit (JSString.slice name (↑p) (↑p + 1)) = true
    · rw [InstallLockRules.jobNameFrom_hex name p part count h_loop.2 hh] at hj
      rw [← ensures_1_1] at hh
      simp_all
    · rw [InstallLockRules.jobNameFrom_other name p part count h_loop.2 (by simpa using hh)] at hj
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hj if_cond_2
      exact if_cond_2 ⟨⟨hj.1.1, hj.1.2.1⟩, hj.1.2.2⟩

prove_correct decimal by
  velvet_vcgen [decimal] with finish

prove_correct digitsEnd by
  velvet_vcgen [digitsEnd] with finish

prove_correct digitsValueFrom by
  velvet_vcgen [digitsValueFrom] with finish

prove_correct jobRecordOf by
  velvet_vcgen [jobRecordOf] with (expose_names; try finish)
  · intro s n _ _ h
    have := congrArg String.length h
    rw [if_cond, InstallLockRules.record_length] at this
    simp at this
  · intro s n hs _ h
    subst h
    simp only [Pure.maxSession] at hs
    obtain ⟨_, h1, h10, hsp, hnl, _, _⟩ := InstallLockRules.record_read s n (by exact_mod_cast hs) a ensures_1 ensures_2 ensures_3 ensures_4
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_1
    rcases if_cond_1 with ((h | h) | h) | h <;> simp_all <;> omega
  · intro s n hs hn h
    subst h
    simp only [Pure.maxSession] at hs
    obtain ⟨_, _, _, _, _, _, hname⟩ := InstallLockRules.record_read s n (by exact_mod_cast hs) a ensures_1 ensures_2 ensures_3 ensures_4
    rw [hname, hn] at ensures_1_4
    simp_all
  · intro _
    simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, Decidable.not_not] at if_cond_1
    obtain ⟨⟨⟨ha0, _⟩, hsp⟩, hnl⟩ := if_cond_1
    simp only [Bool.not_eq_true', decide_eq_false_iff_not, Decidable.not_not] at if_cond_2
    simp only [Bool.not_eq_true', decide_eq_false_iff_not, not_lt] at if_cond_3
    simp only [Bool.not_eq_true', Bool.not_eq_false] at if_cond_4
    obtain ⟨m, rfl⟩ := Int.eq_ofNat_of_zero_le ensures_1
    have hmle : m ≤ text.length := by exact_mod_cast ensures_2
    refine ⟨?_, ?_, ?_, ?_⟩
    · rw [ensures_1_1]
      apply InstallLockRules.digitsValueFrom_nonneg _ _ _ 0 0 rfl (le_refl 0)
      intro k hk
      rw [InstallLockRules.slice_prefix_len text m hmle] at hk
      rw [InstallLockRules.slice_of_prefix text m k hk]
      exact ensures_3 k (by exact_mod_cast hk)
    · simp only [Pure.maxSession]; omega
    · rw [← ensures_1_4]; exact if_cond_4
    · rw [← ensures_1_2, if_cond_2]
      exact InstallLockRules.record_split text m ensures_1 hsp hnl
  · intro s n hs _ h
    subst h
    simp only [Pure.maxSession] at hs
    obtain ⟨_, _, _, _, _, hdig, _⟩ := InstallLockRules.record_read s n (by exact_mod_cast hs) a ensures_1 ensures_2 ensures_3 ensures_4
    rw [hdig, InstallLockRules.digitsValue_decimal] at ensures_1_1
    simp only [decide_eq_true_eq] at if_cond_4
    rw [ensures_1_1, ensures_1_3] at if_cond_4
    have : (s : Int) ≤ 4294967295 := by exact_mod_cast hs
    omega
  · intro s n hs _ h
    subst h
    simp only [Pure.maxSession] at hs
    obtain ⟨_, _, _, _, _, hdig, _⟩ := InstallLockRules.record_read s n (by exact_mod_cast hs) a ensures_1 ensures_2 ensures_3 ensures_4
    rw [hdig, InstallLockRules.digitsValue_decimal] at ensures_1_1
    rw [ensures_1_1] at ensures_1_2
    simp only [decide_eq_true_eq, hdig] at if_cond_4
    exact absurd ensures_1_2 if_cond_4

prove_correct takeover by
  velvet_vcgen [takeover] with (expose_names; try finish)
  all_goals
    unfold Pure.takeover
    by_cases h0 : record.kind = 0 <;> by_cases h2 : record.kind = 2 <;>
      by_cases hp : JSString.slice record.name 0 ↑lockPrefix.length = lockPrefix <;>
      by_cases hs : record.session = session <;> cases live <;> simp_all

prove_correct spotEmptyNamesNone by
  velvet_vcgen [spotEmptyNamesNone] with finish

prove_correct spotWrittenRecordRead by
  velvet_vcgen [spotWrittenRecordRead] with (expose_names; try finish)
  have hjob : Pure.isJobName "Local\\pdd-kit-install-ab-cd-0123456789abcdef" = true := by
    simp (config := {decide := true}) [Pure.isJobName, Pure.jobNameFrom]
  have hk2 : a.kind = 2 := ensures_4 7 "Local\\pdd-kit-install-ab-cd-0123456789abcdef" (by simp [Pure.maxSession]) hjob (by decide)
  obtain ⟨h0, _, _, htext⟩ := ensures_3 hk2
  obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
  rw [hm] at htext
  have hsplit : ("7 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n" : String) = "7" ++ " " ++ "Local\\pdd-kit-install-ab-cd-0123456789abcdef" ++ "\n" := by decide
  rw [hsplit] at htext
  obtain ⟨hd, hn⟩ := InstallLockRules.record_eq m _ _ _ (by decide) htext.symm
  have hk : Pure.decimal ((7 : Nat) : Int) = "7" := by decide
  rw [← hk] at hd
  have := InstallLockRules.decimal_inj m 7 hd
  subst this
  simp [hk2, hn, hm]

prove_correct spotLargestSessionRead by
  velvet_vcgen [spotLargestSessionRead] with (expose_names; try finish)
  have hjob : Pure.isJobName "Local\\pdd-kit-install-ab-cd-0123456789abcdef" = true := by
    simp (config := {decide := true}) [Pure.isJobName, Pure.jobNameFrom]
  exact ensures_4 4294967295 "Local\\pdd-kit-install-ab-cd-0123456789abcdef" (by simp [Pure.maxSession]) hjob (by decide)

prove_correct spotPastLargestSessionUnknown by
  velvet_vcgen [spotPastLargestSessionUnknown] with (expose_names; try finish)
  rcases ensures_2 with h | h | h
  · exact absurd (ensures_1.mp h) (by decide)
  · exact h
  · exfalso
    obtain ⟨h0, hmax, hname, htext⟩ := ensures_3 h
    obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
    rw [hm] at htext hmax
    have hsplit : ("4294967296 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n" : String) = "4294967296" ++ " " ++ "Local\\pdd-kit-install-ab-cd-0123456789abcdef" ++ "\n" := by decide
    rw [hsplit] at htext
    obtain ⟨hd, _⟩ := InstallLockRules.record_eq m _ _ _ (by decide) htext.symm
    have hk : Pure.decimal ((4294967296 : Nat) : Int) = "4294967296" := by decide
    rw [← hk] at hd
    have := InstallLockRules.decimal_inj m 4294967296 hd
    subst this
    simp [Pure.maxSession] at hmax

prove_correct spotLeadingZeroUnknown by
  velvet_vcgen [spotLeadingZeroUnknown] with (expose_names; try finish)
  rcases ensures_2 with h | h | h
  · exact absurd (ensures_1.mp h) (by decide)
  · exact h
  · exfalso
    obtain ⟨h0, hmax, hname, htext⟩ := ensures_3 h
    obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
    rw [hm] at htext hmax
    have hsplit : ("07 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n" : String) = "07" ++ " " ++ "Local\\pdd-kit-install-ab-cd-0123456789abcdef" ++ "\n" := by decide
    rw [hsplit] at htext
    obtain ⟨hd, _⟩ := InstallLockRules.record_eq m _ _ _ (by decide) htext.symm
    have hv := InstallLockRules.digitsValue_decimal m
    rw [hd] at hv
    have h7 : Pure.digitsValueFrom "07" 0 0 = 7 := by
      simp (config := {decide := true}) [Pure.digitsValueFrom, JSString.slice, JSString.indexOf, JSString.indexOf.go]
    rw [h7] at hv
    have : m = 7 := by omega
    subst this
    revert hd
    decide

prove_correct spotNoNewlineUnknown by
  velvet_vcgen [spotNoNewlineUnknown] with (expose_names; try finish)
  rcases ensures_2 with h | h | h
  · exact absurd (ensures_1.mp h) (by decide)
  · exact h
  · exfalso
    obtain ⟨h0, hmax, hname, htext⟩ := ensures_3 h
    obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
    rw [hm] at htext hmax
    have := InstallLockRules.record_has_newline (Pure.decimal ↑m) a.name
    rw [← htext] at this
    revert this
    decide

prove_correct spotShortNameUnknown by
  velvet_vcgen [spotShortNameUnknown] with (expose_names; try finish)
  rcases ensures_2 with h | h | h
  · exact absurd (ensures_1.mp h) (by decide)
  · exact h
  · exfalso
    obtain ⟨h0, hmax, hname, htext⟩ := ensures_3 h
    obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
    rw [hm] at htext hmax
    have hsplit : ("7 Local\\pdd-kit-install-ab-cd-0123456789abcde\n" : String) = "7" ++ " " ++ "Local\\pdd-kit-install-ab-cd-0123456789abcde" ++ "\n" := by decide
    rw [hsplit] at htext
    obtain ⟨_, hn⟩ := InstallLockRules.record_eq m _ _ _ (by decide) htext.symm
    rw [hn] at hname
    revert hname
    simp (config := {decide := true}) [Pure.isJobName, Pure.jobNameFrom]

prove_correct spotCapitalHexUnknown by
  velvet_vcgen [spotCapitalHexUnknown] with (expose_names; try finish)
  rcases ensures_2 with h | h | h
  · exact absurd (ensures_1.mp h) (by decide)
  · exact h
  · exfalso
    obtain ⟨h0, hmax, hname, htext⟩ := ensures_3 h
    obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
    rw [hm] at htext hmax
    have hsplit : ("7 Local\\pdd-kit-install-AB-cd-0123456789abcdef\n" : String) = "7" ++ " " ++ "Local\\pdd-kit-install-AB-cd-0123456789abcdef" ++ "\n" := by decide
    rw [hsplit] at htext
    obtain ⟨_, hn⟩ := InstallLockRules.record_eq m _ _ _ (by decide) htext.symm
    rw [hn] at hname
    revert hname
    simp (config := {decide := true}) [Pure.isJobName, Pure.jobNameFrom]

prove_correct spotNoVolumeUnknown by
  velvet_vcgen [spotNoVolumeUnknown] with (expose_names; try finish)
  rcases ensures_2 with h | h | h
  · exact absurd (ensures_1.mp h) (by decide)
  · exact h
  · exfalso
    obtain ⟨h0, hmax, hname, htext⟩ := ensures_3 h
    obtain ⟨m, hm⟩ := Int.eq_ofNat_of_zero_le h0
    rw [hm] at htext hmax
    have hsplit : ("7 Local\\pdd-kit-install--cd-0123456789abcdef\n" : String) = "7" ++ " " ++ "Local\\pdd-kit-install--cd-0123456789abcdef" ++ "\n" := by decide
    rw [hsplit] at htext
    obtain ⟨_, hn⟩ := InstallLockRules.record_eq m _ _ _ (by decide) htext.symm
    rw [hn] at hname
    revert hname
    simp (config := {decide := true}) [Pure.isJobName, Pure.jobNameFrom]

prove_correct spotNoJobGoesOn by
  velvet_vcgen [spotNoJobGoesOn]
  simp (config := {decide := true})

prove_correct spotUnknownStops by
  velvet_vcgen [spotUnknownStops]
  simp (config := {decide := true})

prove_correct spotOtherLockStops by
  velvet_vcgen [spotOtherLockStops]
  simp (config := {decide := true})

prove_correct spotSameSessionEnds by
  velvet_vcgen [spotSameSessionEnds]
  simp (config := {decide := true})

prove_correct spotOtherLiveSessionStops by
  velvet_vcgen [spotOtherLiveSessionStops]
  simp (config := {decide := true})

prove_correct spotOtherGoneSessionGoesOn by
  velvet_vcgen [spotOtherGoneSessionGoesOn]
  simp (config := {decide := true})

