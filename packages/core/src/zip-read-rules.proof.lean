import «zip-read-rules.def»
import «zip-read-rules.spec»

set_option velvet.semantics.termination "total"

open ZipReadRules

prove_correct u16 by
  velvet_vcgen [u16] with (expose_names; try finish)

prove_correct u32 by
  velvet_vcgen [u32] with (expose_names; try finish)

prove_correct u64 by
  velvet_vcgen [u64] with (expose_names; try finish)

prove_correct exact by
  velvet_vcgen [exact] with (expose_names; try finish)

prove_correct endsAt by
  velvet_vcgen [endsAt] with (expose_names; try finish)

prove_correct lastEndFrom by
  velvet_vcgen [lastEndFrom] with (expose_names; try finish)

prove_correct lastEndAt by
  velvet_vcgen [lastEndAt] with (expose_names; try finish)
  -- A step that finds an end record, and one that doesn't.
  all_goals try (dsimp only; exact lastEnd_found tail found c invariant_1 h_loop (ensures_1 ▸ if_cond))
  all_goals try (dsimp only; exact lastEnd_next tail found c invariant_1 h_loop (ensures_1 ▸ if_cond))
  -- When the loop stops, what it found is the search's answer, and the search's facts follow.
  all_goals try (have hf := lastEnd_exit tail found c invariant_1 h_done_with; have hs := lastEndFrom_spec tail 0; subst hf)
  all_goals try rfl
  all_goals try (exact hs.1)
  all_goals try (exact hs.2.1)
  all_goals try (intro e he hend; have := hs.2.2 e (by have := endsAt_fits tail e hend; omega) hend; omega)
  all_goals try (intro hlen e hend; have := hs.2.2 e (by have := endsAt_fits tail e hend; omega) hend; omega)


prove_correct oneDisk by
  velvet_vcgen [oneDisk] with (expose_names; try finish)

prove_correct locatorBefore by
  velvet_vcgen [locatorBefore] with (expose_names; try finish)

prove_correct endSaturated by
  velvet_vcgen [endSaturated] with (expose_names; try finish)

prove_correct locatorOk by
  velvet_vcgen [locatorOk] with (expose_names; try finish)

prove_correct endRecordAt by
  velvet_vcgen [endRecordAt] with (expose_names; try finish)
  all_goals
    simp only [Pure.endRecordAt, Pure.locatorBefore, Pure.locatorOk, Pure.exact, Pure.endSaturated] at *
    split_ifs <;> (try simp_all) <;> (try intros) <;> (try simp_all) <;> (try omega) <;> (try (norm_cast at *; omega))
      <;> (try (split <;> (try simp_all) <;> (try omega) <;> (try tauto)))


prove_correct zip64End by
  velvet_vcgen [zip64End] with (expose_names; try finish)
  all_goals
    simp only [Pure.zip64End, Pure.exact] at *
    split_ifs <;> simp_all <;> omega

prove_correct headerLength by
  velvet_vcgen [headerLength] with (expose_names; try finish)

prove_correct extraStart by
  velvet_vcgen [extraStart] with (expose_names; try finish)

prove_correct extraEnd by
  velvet_vcgen [extraEnd] with (expose_names; try finish)

prove_correct blockAfter by
  velvet_vcgen [blockAfter] with (expose_names; try finish)
  all_goals (simp only [Pure.blockAfter] at *; try omega)

prove_correct zip64BlockFrom by
  velvet_vcgen [zip64BlockFrom] with (expose_names; try finish)

prove_correct zip64Block by
  velvet_vcgen [zip64Block] with (expose_names; try finish)
  -- When the walk stops, what it found is the walk's answer.
  all_goals try (exact block_exit d «from» «end» found x walking invariant_1 h_done_with)
  -- A block past the field's end, a ZIP64 block, and any other block.
  all_goals try (
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    obtain ⟨hw, hx⟩ := h_loop
    subst hw
    rw [if_pos rfl] at invariant_1
    obtain ⟨hfound, hsame⟩ := invariant_1
    subst found
    dsimp only
    first
      | (rw [if_neg (by decide), ← hsame]; exact (zip64BlockFrom_past d x «end» hx (by omega)).symm)
      | (rw [if_neg (by decide), ← hsame, zip64BlockFrom_found d x «end» hx (by omega) (by omega)])
      | (rw [if_pos rfl]; refine ⟨rfl, ?_⟩; rw [← hsame, zip64BlockFrom_next d x «end» hx (by omega) (by omega), ensures_1]))


prove_correct sizeSaturated by
  velvet_vcgen [sizeSaturated] with (expose_names; try finish)

prove_correct compressedSaturated by
  velvet_vcgen [compressedSaturated] with (expose_names; try finish)

prove_correct localSaturated by
  velvet_vcgen [localSaturated] with (expose_names; try finish)

prove_correct zip64Needs by
  velvet_vcgen [zip64Needs] with (expose_names; try finish)

prove_correct compressedSlot by
  velvet_vcgen [compressedSlot] with (expose_names; try finish)

prove_correct localSlot by
  velvet_vcgen [localSlot] with (expose_names; try finish)

prove_correct headerOkWith by
  velvet_vcgen [headerOkWith] with (expose_names; try finish)

prove_correct compressedWith by
  velvet_vcgen [compressedWith] with (expose_names; try finish)

prove_correct localWith by
  velvet_vcgen [localWith] with (expose_names; try finish)

prove_correct zip64BlockOf by
  velvet_vcgen [zip64BlockOf] with (expose_names; try finish)

prove_correct headerOk by
  velvet_vcgen [headerOk] with (expose_names; try finish)

prove_correct headerEnd by
  velvet_vcgen [headerEnd] with (expose_names; try finish)
  all_goals (simp only [Pure.headerEnd, Pure.headerLength] at *; try omega)

prove_correct headerAt by
  velvet_vcgen [headerAt] with (expose_names; try finish)

prove_correct headersFrom by
  velvet_vcgen [headersFrom] with (expose_names; try finish)

prove_correct centralEntries by
  velvet_vcgen [centralEntries] with (expose_names; try finish)
  -- The walk starts at the first header.
  all_goals try (exact (headerAt_zero d 0).symm)
  -- When it stops: refused, or every header taken and the directory's end reached.
  all_goals try (simp only [Bool.false_eq_true, false_iff]; exact central_refused d count «at» n ok invariant_1 invariant_3 h_done_with if_cond)
  all_goals try (simp only [true_iff]; exact central_accepted d count «at» n ok invariant_1 invariant_3 h_done_with if_cond)
  -- A header taken: the next one starts where it ends, the walk goes on, and its fields are pushed.
  all_goals try (rw [headerAt_succ, ← invariant_2, ensures_1_8]; rfl)
  all_goals try (
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    obtain ⟨hok, hn⟩ := h_loop
    subst hok
    simp only [ite_true] at invariant_3 ⊢
    have hOk : Pure.headerOk d «at» = true := by
      rw [headerOk_of_block, ← ensures_1, ← ensures_1_1, ← ensures_1_2, ← ensures_1_3]; exact if_cond
    rw [walk_taken d count «at» n invariant_3 hn hOk, ensures_1_8]
    rfl)
  all_goals try (
    intro k h1 h2 h3 h4 h5
    simp only [Array.size_push] at h1 h2 h3 h4 h5
    rw [push_get _ _ _ h1, push_get _ _ _ h2, push_get _ _ _ h3, push_get _ _ _ h4, push_get _ _ _ h5]
    simp only [invariant_4, invariant_5, invariant_6, invariant_7, invariant_8]
    by_cases hkn : k < n
    · simp only [hkn, ite_true]
      exact invariant_9 k (by omega) (by omega) (by omega) (by omega) (by omega)
    · simp only [hkn, ite_false]
      have hk' : k = n := by omega
      have hb : Pure.zip64BlockOf d «at» = a_2 := by rw [ensures_1_2, ensures_1, ensures_1_1]; rfl
      rw [hk', ← invariant_2, hb]
      subst ensures_1_4 ensures_1_5 ensures_1_6 ensures_1_7
      simp)
  -- A header refused: the directory isn't taken.
  all_goals try (
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    obtain ⟨hok, hn⟩ := h_loop
    subst hok
    simp only [ite_true] at invariant_3
    simp only [Bool.false_eq_true, ite_false]
    have hOk : ¬Pure.headerOk d «at» = true := by
      rw [headerOk_of_block, ← ensures_1, ← ensures_1_1, ← ensures_1_2, ← ensures_1_3]; exact if_cond
    exact walk_refused d count «at» n invariant_3 hn hOk)


prove_correct localHeaderAt by
  velvet_vcgen [localHeaderAt] with (expose_names; try finish)

prove_correct dataStartOf by
  velvet_vcgen [dataStartOf] with (expose_names; try finish)

prove_correct spanEndOf by
  velvet_vcgen [spanEndOf] with (expose_names; try finish)

prove_correct endBefore by
  velvet_vcgen [endBefore] with (expose_names; try finish)

prove_correct entryFits by
  velvet_vcgen [entryFits] with (expose_names; try finish)

prove_correct entrySpans by
  velvet_vcgen [entrySpans] with expose_names
  -- Taken: every entry fits, so each lies inside, before the directory, and ends before any later one starts.
  all_goals try (
    have hok : ok = true := by simpa using if_cond_1
    subst hok
    have hk : k = locals.size := by
      simp only [Bool.true_and, decide_eq_true_eq, not_lt] at h_done_with; omega
    subst hk
    intro _
    first
      | (intro i j hij hj; exact (fits_ordered locals compressed headers directoryStart _ invariant_4 j hj).2 i hij)
      | (intro k' hk'
         have hf := invariant_4 k' hk'
         have hs := fits_span locals compressed headers k' directoryStart hf
         have hp := fits_parts locals compressed headers k' directoryStart hf
         have ho := (fits_ordered locals compressed headers directoryStart _ invariant_4 k' hk').1
         exact ⟨ho, hs.1, hs.2, hp.2.2.2.2.2⟩))
  all_goals try grind
  -- Refused: the sizes differ, or an entry doesn't fit.
  all_goals try (
    simp only [false_iff]
    rintro ⟨hc, hh, hall⟩
    first
      | (simp_all)
      | (have := invariant_5 (by simpa using if_cond_1); exact this.2 (hall k this.1)))

prove_correct hexDigit by
  velvet_vcgen [hexDigit] with (expose_names; try finish)

prove_correct hexBytes by
  velvet_vcgen [hexBytes] with (expose_names; try finish)

prove_correct hexOf by
  velvet_vcgen [hexOf] with (expose_names; try finish)

prove_correct hexValueFrom by
  velvet_vcgen [hexValueFrom] with (expose_names; try finish)

prove_correct hexNumber by
  velvet_vcgen [hexNumber] with (expose_names; try finish)

prove_correct spotEmptyArchive by
  velvet_vcgen [spotEmptyArchive] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotDirectoryRightBefore by
  velvet_vcgen [spotDirectoryRightBefore] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotDirectoryGapRefused by
  velvet_vcgen [spotDirectoryGapRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotCommentEndsFile by
  velvet_vcgen [spotCommentEndsFile] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotCommentPastFileRefused by
  velvet_vcgen [spotCommentPastFileRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotSecondDiskRefused by
  velvet_vcgen [spotSecondDiskRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotSaturatedNeedsLocator by
  velvet_vcgen [spotSaturatedNeedsLocator] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotSaturatedStartRefused by
  velvet_vcgen [spotSaturatedStartRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotZip64Locator by
  velvet_vcgen [spotZip64Locator] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotUnsaturatedLocator by
  velvet_vcgen [spotUnsaturatedLocator] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotLocatorSecondDiskRefused by
  velvet_vcgen [spotLocatorSecondDiskRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotZip64End by
  velvet_vcgen [spotZip64End] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotZip64AgreesWithEnd by
  velvet_vcgen [spotZip64AgreesWithEnd] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotZip64DisagreesRefused by
  velvet_vcgen [spotZip64DisagreesRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotZip64NotAtLocatorRefused by
  velvet_vcgen [spotZip64NotAtLocatorRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotZip64TooBigRefused by
  velvet_vcgen [spotZip64TooBigRefused] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotLastEndRecord by
  velvet_vcgen [spotLastEndRecord] with (expose_names; try finish)
  all_goals
    subst ensures_1
    rw [ensures_1_1]
    decide +kernel

prove_correct spotNoEndRecord by
  velvet_vcgen [spotNoEndRecord] with (expose_names; try finish)
  all_goals
    subst ensures_1
    rw [ensures_1_1]
    decide +kernel

prove_correct spotOneHeader by
  velvet_vcgen [spotOneHeader] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    have hok : a_2.ok = true := ensures_1_2.mpr (by decide +kernel)
    have hs := ensures_2 hok
    have hv := ensures_3 hok 0 (by rw [hs.1]; decide +kernel) (by rw [hs.2.1]; decide +kernel) (by rw [hs.2.2.1]; decide +kernel) (by rw [hs.2.2.2.1]; decide +kernel) (by rw [hs.2.2.2.2]; decide +kernel)
    simp only [hok, hs.1, hs.2.1, hs.2.2.1, hs.2.2.2.1, hs.2.2.2.2, hv.1, hv.2.1, hv.2.2.1, hv.2.2.2.1, hv.2.2.2.2]
    try decide +kernel

prove_correct spotCountTooSmallRefused by
  velvet_vcgen [spotCountTooSmallRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotCountTooLargeRefused by
  velvet_vcgen [spotCountTooLargeRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotHeaderSignatureRefused by
  velvet_vcgen [spotHeaderSignatureRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotZip64Header by
  velvet_vcgen [spotZip64Header] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    have hok : a_2.ok = true := ensures_1_2.mpr (by decide +kernel)
    have hs := ensures_2 hok
    have hv := ensures_3 hok 0 (by rw [hs.1]; decide +kernel) (by rw [hs.2.1]; decide +kernel) (by rw [hs.2.2.1]; decide +kernel) (by rw [hs.2.2.2.1]; decide +kernel) (by rw [hs.2.2.2.2]; decide +kernel)
    simp only [hok, hs.1, hs.2.1, hs.2.2.1, hs.2.2.2.1, hs.2.2.2.2, hv.1, hv.2.1, hv.2.2.1, hv.2.2.2.1, hv.2.2.2.2]
    try decide +kernel

prove_correct spotZip64BlockShortRefused by
  velvet_vcgen [spotZip64BlockShortRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotZip64BlockByteShortRefused by
  velvet_vcgen [spotZip64BlockByteShortRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotZip64BlockInCommentRefused by
  velvet_vcgen [spotZip64BlockInCommentRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotZip64BlockMissingRefused by
  velvet_vcgen [spotZip64BlockMissingRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotEntriesBackToBack by
  velvet_vcgen [spotEntriesBackToBack] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    have hok : a_2.ok = true := ensures_1_2.mpr (by decide +kernel)
    have hs := ensures_4 hok
    simp only [hok, hs.1, hs.2 0 (by rw [hs.1]; decide +kernel), hs.2 1 (by rw [hs.1]; decide +kernel)]
    try decide +kernel

prove_correct spotEntriesOverlapRefused by
  velvet_vcgen [spotEntriesOverlapRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotEntryIntoDirectoryRefused by
  velvet_vcgen [spotEntryIntoDirectoryRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel

prove_correct spotLocalSignatureRefused by
  velvet_vcgen [spotLocalSignatureRefused] with (expose_names; try finish)
  all_goals
    subst ensures_1
    subst ensures_1_1
    rw [ensures_1_2]
    decide +kernel
