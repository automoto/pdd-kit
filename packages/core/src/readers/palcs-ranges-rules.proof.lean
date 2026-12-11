import «palcs-ranges-rules.def»
import «palcs-ranges-rules.spec»

set_option velvet.semantics.termination "total"

open PalcsRangesRules

prove_correct positionRead by
  velvet_vcgen [positionRead] with finish

prove_correct entryRead by
  velvet_vcgen [entryRead] with finish

prove_correct readBefore by
  velvet_vcgen [readBefore] with finish

prove_correct readRecords by
  velvet_vcgen [readRecords] with (expose_names)
  all_goals (try (first | omega | (simp [readBefore_zero]; done) | (intro k hk; omega) | (intro k j hk; omega)))
  all_goals (try (have hi : i = entries.size := by omega
                  subst hi; assumption))
  -- A step that reads entries[i] pushes its record at the count of read entries before it, so each earlier record stays.
  all_goals (try (
    have hr : Pure.entryRead entries[i]! = true := by rw [← ensures_1]; exact if_cond
    first
      | (rw [Array.size_push, invariant_2, readBefore_succ entries i h_loop]; simp [hr])
      | (intro k hk hrk
         simp only [Array.size_push]
         by_cases hki : k < i
         · have := invariant_3 k hki hrk; omega
         · obtain rfl : k = i := by omega
           omega)
      | (intro k j hk hrk hj hjl
         subst hj
         by_cases hki : k < i
         · have hb := invariant_3 k hki hrk
           simp only [push_get_lt _ _ _ hb]
           first | exact invariant_4 k _ hki hrk rfl hb | exact invariant_5 k _ hki hrk rfl hb
         · obtain rfl : k = i := by omega
           simp only [push_get_of_eq _ _ _ invariant_2.symm]
           simp)))
  -- A step that doesn't read entries[i] pushes nothing.
  all_goals (try (
    have hf : Pure.entryRead entries[i]! = false := by
      rw [← ensures_1]; simpa using if_cond
    have earlier : ∀ k, k < i + 1 → Pure.entryRead entries[k]! = true → k < i := by
      intro k hk hrk
      rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
      · exact h
      · subst h; rw [hf] at hrk; exact absurd hrk (by simp)
    first
      | (rw [invariant_2, readBefore_succ entries i h_loop]; simp [hf])
      | (intro k hk hrk; exact invariant_3 k (earlier k hk hrk) hrk)
      | (intro k j hk hrk hj hjl
         first | exact invariant_4 k j (earlier k hk hrk) hrk hj hjl | exact invariant_5 k j (earlier k hk hrk) hrk hj hjl)))

prove_correct unreadEntries by
  velvet_vcgen [unreadEntries] with (expose_names)
  all_goals (try (first | omega | (simp [readBefore_zero]; done) | (intro k hk; omega) | (intro k j hk; omega)))
  all_goals (try (have hi : i = entries.size := by omega
                  subst hi; assumption))
  -- A step that doesn't read entries[i] pushes its index at the count of unread entries before it, so each earlier one stays.
  all_goals (try (
    have hf : Pure.entryRead entries[i]! = false := by
      rw [← ensures_1]; simpa using if_cond
    first
      | (rw [Array.size_push, readBefore_succ entries i h_loop]; simp [hf]; omega)
      | (intro k hk hrk
         simp only [Array.size_push]
         by_cases hki : k < i
         · have := invariant_3 k hki hrk; omega
         · obtain rfl : k = i := by omega
           have := readBefore_le entries k (by omega)
           omega)
      | (intro k j hk hrk hj hjl
         by_cases hki : k < i
         · have h3 := invariant_3 k hki hrk
           have hjlt : j < unread.size := by omega
           rw [push_get_lt _ _ _ hjlt]
           exact invariant_4 k j hki hrk hj hjlt
         · obtain rfl : k = i := by omega
           have hjs : j = unread.size := by omega
           rw [push_get_of_eq _ _ _ hjs])))
  -- A step that reads entries[i] pushes nothing.
  all_goals (try (
    have hr : Pure.entryRead entries[i]! = true := by
      rw [← ensures_1]; simpa using if_cond
    have earlier : ∀ k, k < i + 1 → ¬ Pure.entryRead entries[k]! = true → k < i := by
      intro k hk hrk
      rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
      · exact h
      · subst h; exact absurd hr hrk
    first
      | (rw [readBefore_succ entries i h_loop]; simp [hr]; omega)
      | (intro k hk hrk; exact invariant_3 k (earlier k hk hrk) hrk)
      | (intro k j hk hrk hj hjl; exact invariant_4 k j (earlier k hk hrk) hrk hj hjl)))

prove_correct sampleEntries by
  velvet_vcgen [sampleEntries] with finish

/-- How many of the sample's entries are read before each of its places: its first, in palcs's shape, alone. -/
theorem sample_read_1 : Pure.readBefore Pure.sampleEntries 1 = 1 := by
  rw [readBefore_succ _ 0 (by decide), readBefore_zero]; decide

theorem sample_read_2 : Pure.readBefore Pure.sampleEntries 2 = 1 := by
  rw [readBefore_succ _ 1 (by decide), sample_read_1]; decide

theorem sample_read_3 : Pure.readBefore Pure.sampleEntries 3 = 1 := by
  rw [readBefore_succ _ 2 (by decide), sample_read_2]; decide

prove_correct spotRecordStart by
  velvet_vcgen [spotRecordStart] with (expose_names)
  · exact absurd (by rw [ensures_1_1, ensures_1]; exact sample_read_3) if_cond
  · have hk : 0 < a.size := by rw [ensures_1]; decide
    have hr : Pure.entryRead a[0]! = true := by rw [ensures_1]; decide
    have h := (ensures_4 0 _ hk hr rfl (ensures_2 0 hk hr)).1
    rw [readBefore_zero] at h
    rw [h, ensures_1]; decide

prove_correct spotRecordCharacter by
  velvet_vcgen [spotRecordCharacter] with (expose_names)
  · exact absurd (by rw [ensures_1_1, ensures_1]; exact sample_read_3) if_cond
  · have hk : 0 < a.size := by rw [ensures_1]; decide
    have hr : Pure.entryRead a[0]! = true := by rw [ensures_1]; decide
    have h := (ensures_4 0 _ hk hr rfl (ensures_2 0 hk hr)).2
    rw [readBefore_zero] at h
    rw [h, ensures_1]; decide

prove_correct spotRecordConstruct by
  velvet_vcgen [spotRecordConstruct] with (expose_names)
  · exact absurd (by rw [ensures_1_1, ensures_1]; exact sample_read_3) if_cond
  · have hk : 0 < a.size := by rw [ensures_1]; decide
    have hr : Pure.entryRead a[0]! = true := by rw [ensures_1]; decide
    have h := (ensures_3 0 _ hk hr rfl (ensures_2 0 hk hr)).2.1
    rw [readBefore_zero] at h
    rw [h, ensures_1]; decide

prove_correct spotUnshapedUnread by
  velvet_vcgen [spotUnshapedUnread] with (expose_names)
  · exact absurd (by have h := ensures_1_1; rw [ensures_1, show Pure.sampleEntries.size = 3 from rfl, sample_read_3] at h; omega) if_cond
  · have hsize : a_1.size = 2 := by
      have h := ensures_1_1; rw [ensures_1, show Pure.sampleEntries.size = 3 from rfl, sample_read_3] at h; omega
    have h := ensures_3 1 0 (by rw [ensures_1]; decide) (by rw [ensures_1]; decide) (by rw [ensures_1, sample_read_1]) (by omega)
    simpa using h

prove_correct spotNegativeEndUnread by
  velvet_vcgen [spotNegativeEndUnread] with (expose_names)
  · exact absurd (by have h := ensures_1_1; rw [ensures_1, show Pure.sampleEntries.size = 3 from rfl, sample_read_3] at h; omega) if_cond
  · have hsize : a_1.size = 2 := by
      have h := ensures_1_1; rw [ensures_1, show Pure.sampleEntries.size = 3 from rfl, sample_read_3] at h; omega
    have h := ensures_3 2 1 (by rw [ensures_1]; decide) (by rw [ensures_1]; decide) (by rw [ensures_1, sample_read_2]) (by omega)
    simpa using h

prove_correct spotOriginRead by
  velvet_vcgen [spotOriginRead] with (expose_names; try finish)
  simp [Pure.spotOriginRead, Pure.positionRead]

prove_correct spotNegativeCharacter by
  velvet_vcgen [spotNegativeCharacter] with (expose_names; try finish)
  simp [Pure.spotNegativeCharacter, Pure.positionRead]

prove_correct spotEmpty by
  velvet_vcgen [spotEmpty] with (expose_names; try finish)
