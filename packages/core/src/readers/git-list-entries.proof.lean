import «git-list-entries.def»
import «git-list-entries.spec»

set_option velvet.semantics.termination "total"

prove_correct entriesFrom by
  velvet_vcgen [entriesFrom] with (expose_names; try finish)

prove_correct readEntries by
  velvet_vcgen [readEntries] with (expose_names; try finish)
  -- What the loop leaves is the reading of the whole listing.
  all_goals first
    | (rw [← invariant_2, GitListEntries.nlf_end _ _ _ _ _ _ _ h_done_with])
    | (rw [← invariant_2, GitListEntries.nlf_step text separator i entry count records empties h_loop]; simp_all)
    | (have hr : (Pure.entriesFrom text separator 0 "" 0 #[] #[]).rest = entry := by
         rw [← invariant_2, GitListEntries.nlf_end _ _ _ _ _ _ _ h_done_with]
       by_cases h0 : text.length = 0
       · have he : text = "" := String.length_eq_zero_iff.mp h0
         rw [GitListEntries.nlf_end _ _ _ _ _ _ _ (by omega)] at hr
         simp [he, ← hr]
       · have hne : text ≠ "" := fun h => h0 (by rw [h]; rfl)
         rw [← hr, GitListEntries.nlf_rest text separator _ 0 "" 0 #[] #[] rfl (by omega)]
         simp [hne])
    | (have hr : (Pure.entriesFrom text separator 0 "" 0 #[] #[]).records = records := by
         rw [← invariant_2, GitListEntries.nlf_end _ _ _ _ _ _ _ h_done_with]
       intro k hk
       have := GitListEntries.nlf_records text separator _ 0 "" 0 #[] #[] rfl (by simp) k (by rw [hr]; exact hk)
       rw [hr] at this
       exact this)

/-! The SPOTs follow from the reader's contract: the reading of each listing is computed. -/

prove_correct spotTwoEntries by
  velvet_vcgen [spotTwoEntries] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.entriesFrom, JSString.slice])

prove_correct spotCutShort by
  velvet_vcgen [spotCutShort] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.entriesFrom, JSString.slice])

prove_correct spotEmptyEntry by
  velvet_vcgen [spotEmptyEntry] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.entriesFrom, JSString.slice])

prove_correct spotLineFeedName by
  velvet_vcgen [spotLineFeedName] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.entriesFrom, JSString.slice])

prove_correct spotEmptyListing by
  velvet_vcgen [spotEmptyListing] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.entriesFrom])
