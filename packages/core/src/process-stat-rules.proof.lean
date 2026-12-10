import «process-stat-rules.def»
import «process-stat-rules.spec»

set_option velvet.semantics.termination "total"

open ProcessStatRules

prove_correct isStatSpace by
  velvet_vcgen [isStatSpace] with finish

prove_correct parenEnd by
  velvet_vcgen [parenEnd] with finish

prove_correct spaceEnd by
  velvet_vcgen [spaceEnd] with finish

prove_correct wordEnd by
  velvet_vcgen [wordEnd] with finish

prove_correct allDigits by
  velvet_vcgen [allDigits] with finish

prove_correct digitsValue by
  velvet_vcgen [digitsValue] with finish

prove_correct statGroupOf by
  velvet_vcgen [statGroupOf] with finish

prove_correct lastParenEnd by
  velvet_vcgen [lastParenEnd] with (expose_names; try finish)
  · rw [← invariant_2]
    refine (parenEnd_here stat n ?_).symm
    intro hc; apply h_done_with; simp [hc.1, hc.2]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [parenEnd_skip stat n h_loop.1 h_loop.2]; exact invariant_2

prove_correct skipSpace by
  velvet_vcgen [skipSpace] with (expose_names; try finish)
  all_goals first
    | (rw [invariant_4] at h_done_with
       rw [← invariant_3]; exact (spaceEnd_here text k h_done_with).symm)
    | (rw [invariant_4] at h_loop
       rw [spaceEnd_skip text k h_loop.1 h_loop.2]; exact invariant_3)

prove_correct skipWord by
  velvet_vcgen [skipWord] with (expose_names; try finish)
  all_goals first
    | (rw [invariant_4] at h_done_with
       rw [← invariant_3]
       refine (wordEnd_here text k ?_).symm
       intro hc; apply h_done_with; exact ⟨hc.1, by simp [hc.2]⟩)
    | (rw [invariant_4] at h_loop
       rw [wordEnd_skip text k h_loop.1 (by simpa using h_loop.2)]; exact invariant_3)

prove_correct groupFromDigits by
  velvet_vcgen [groupFromDigits] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.or_eq_true] at *)
  all_goals (try rw [digitsValue_self] at *)
  all_goals (try rw [digitsValue_succ text i k invariant_1] at *)
  all_goals (try rw [allDigits_succ text i k invariant_1])
  all_goals (try exact allDigits_self text i)
  all_goals (try omega)
  all_goals (try simp_all)
  case ensures_1 =>
    intro hall h1 h2
    by_cases hk : k < j
    · exact absurd (allDigits_at text i j k hall invariant_1 hk) (not_le.mpr (h_done_with hk))
    · have hkj : k = j := by omega
      subst hkj
      have := invariant_4 h2
      omega
  case invariant_4 =>
    intro h
    have hnn := digitsValue_nonneg text i k invariant_1 invariant_3
    by_cases hdk : Pure.digitsValue text i k ≤ 2147483647
    · exact invariant_4 hdk
    · have := invariant_5 (by omega); omega
  case invariant_5 =>
    intro h
    by_cases hdk : Pure.digitsValue text i k ≤ 2147483647
    · have := invariant_4 hdk; subst this; exact h
    · have := invariant_5 (by omega); omega
  case invariant_7 =>
    have := digit_le_nine _ h_loop.2
    omega
  case invariant_4 =>
    intro h
    have hnn := digitsValue_nonneg text i k invariant_1 invariant_3
    have hd : 0 ≤ JSString.indexOf "0123456789" (JSString.slice text ↑k (↑k + 1)) := h_loop.2
    by_cases hdk : Pure.digitsValue text i k ≤ 2147483647
    · have := invariant_4 hdk; omega
    · omega

prove_correct statGroupId by
  velvet_vcgen [statGroupId] with (expose_names; try finish)
  all_goals subst_vars
  all_goals (try (repeat (first | exact parenEnd_le _ _ | apply spaceEnd_le | apply wordEnd_le)))
  all_goals
    rw [Pure.statGroupOf]
    dsimp only
    set c := Pure.parenEnd stat stat.length with hc
    set a1 := Pure.spaceEnd stat c with ha1
    set a2 := Pure.wordEnd stat a1 with ha2
    set a3 := Pure.spaceEnd stat a2 with ha3
    set a4 := Pure.wordEnd stat a3 with ha4
    set a5 := Pure.spaceEnd stat a4 with ha5
    set a6 := Pure.wordEnd stat a5 with ha6
    set d := Pure.allDigits stat a5 a6 with hd
    set v := Pure.digitsValue stat a5 a6 with hv
    clear_value c a1 a2 a3 a4 a5 a6 d v
    clear hc ha1 ha2 ha3 ha4 ha5 ha6 hd hv
    split_ifs <;> first
      | omega
      | (rename_i h3
         apply ensures_2
         rintro ⟨hd1, -, -⟩
         rcases h3 with h3 | h3
         · omega
         · exact h3 hd1)
      | (rename_i h3 h4
         simp only [not_or, Bool.not_eq_true, not_le, not_lt, ge_iff_le, gt_iff_lt] at h3 h4
         exact ensures_1_7 (by simpa using h3.2) (by omega) (by omega))

prove_correct spotPlainLine by
  velvet_vcgen [spotPlainLine] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotNameWithParenthesis by
  velvet_vcgen [spotNameWithParenthesis] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotTabSeparator by
  velvet_vcgen [spotTabSeparator] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotLeadingZeros by
  velvet_vcgen [spotLeadingZeros] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotDigitsThenLetter by
  velvet_vcgen [spotDigitsThenLetter] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits]

prove_correct spotLargestGroup by
  velvet_vcgen [spotLargestGroup] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotWrappingGroup by
  velvet_vcgen [spotWrappingGroup] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotZeroGroup by
  velvet_vcgen [spotZeroGroup] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits, Pure.digitsValue]

prove_correct spotSignedGroup by
  velvet_vcgen [spotSignedGroup] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits]

prove_correct spotShortLine by
  velvet_vcgen [spotShortLine] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd]

prove_correct spotEmptyGroup by
  velvet_vcgen [spotEmptyGroup] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd, Pure.spaceEnd, Pure.wordEnd, Pure.allDigits]

prove_correct spotNoParenthesis by
  velvet_vcgen [spotNoParenthesis] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.statGroupOf, Pure.parenEnd]
