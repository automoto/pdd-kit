import «byte-rules.def»

set_option velvet.semantics.termination "total"

namespace ByteRules

theorem push_get (a : Array Int) (v : Int) (i : Nat) (hi : i < a.size + 1) :
    (a.push v)[i]! = if i < a.size then a[i]! else v := by
  rw [getElem!_pos (a.push v) i (by simp; omega)]
  rw [Array.getElem_push]
  split
  · rename_i h
    rw [getElem!_pos a i h]
  · rfl

end ByteRules

prove_correct windowIndex by
  velvet_vcgen [windowIndex] with finish [Pure.windowIndex]

prove_correct byteWindow by
  velvet_vcgen [byteWindow] with (expose_names; try finish)
  all_goals (simp only [Pure.byteWindow, Pure.windowIndex] at *; split_ifs at * <;> omega)

/-- The window lies inside the buffer and never ends before it starts, so `textOfBytes` turns its bounds into numbers exactly. -/
theorem byteWindow_inside_buffer (length start «end» : Int) (h : length ≥ 0) :
    0 ≤ (Pure.byteWindow length start «end»).«from» ∧
      (Pure.byteWindow length start «end»).«from» ≤ (Pure.byteWindow length start «end»).«to» ∧
      (Pure.byteWindow length start «end»).«to» ≤ length := by
  simp only [Pure.byteWindow, Pure.windowIndex]
  split_ifs <;> omega

prove_correct spanIndex by
  velvet_vcgen [spanIndex] with finish [Pure.spanIndex]

prove_correct byteSpan by
  velvet_vcgen [byteSpan] with (expose_names; try finish)
  all_goals (simp only [Pure.byteSpan, Pure.spanIndex] at *; split_ifs at * <;> omega)

/-- The span lies inside the buffer, and a byte of the buffer is in it exactly when it is in the range from `start` up to
`end`: so `blankBytes` blanks, range by range, exactly the bytes of each range that are in the file. -/
theorem byteSpan_keeps_range (length start «end» : Int) (h : length ≥ 0) :
    0 ≤ (Pure.byteSpan length start «end»).«from» ∧
      (Pure.byteSpan length start «end»).«from» ≤ (Pure.byteSpan length start «end»).«to» ∧
      (Pure.byteSpan length start «end»).«to» ≤ length ∧
      ∀ i : Nat, (i : Int) < length →
        ((Pure.byteSpan length start «end»).«from» ≤ i ∧ (i : Int) < (Pure.byteSpan length start «end»).«to» ↔
          start ≤ i ∧ (i : Int) < «end») := by
  simp only [Pure.byteSpan, Pure.spanIndex]
  split_ifs <;> refine ⟨by omega, by omega, by omega, fun i hi => by omega⟩

prove_correct compareBytes by
  velvet_vcgen [compareBytes] with (expose_names; try finish)
  all_goals (simp only [Pure.compareBytes] at *; split_ifs at * <;> omega)

prove_correct blankedBytes by
  velvet_vcgen [blankedBytes] with (expose_names)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Array.size_push] at *)
  all_goals (try omega)
  · rfl
  -- The loop ends with every byte blanked or kept.
  · intro i hi h10 h13
    exact invariant_3 i (by omega) h10 h13
  · intro i hi h
    exact invariant_4 i (by omega) h
  -- A step pushes a space for the byte it reaches, unless that byte is a line break, which it pushes as it is.
  · intro i hi h10 h13
    rw [ByteRules.push_get out _ i (by omega)]
    split
    · exact invariant_3 i (by omega) h10 h13
    · have hi' : i = «at» := by omega
      subst hi'
      simp [h10, h13]
  · intro i hi h
    rw [ByteRules.push_get out _ i (by omega)]
    split
    · exact invariant_4 i (by omega) h
    · have hi' : i = «at» := by omega
      subst hi'
      rcases h with h | h <;> simp [h]
