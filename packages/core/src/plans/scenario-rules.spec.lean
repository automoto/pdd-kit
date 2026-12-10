import «scenario-rules.types»
import LemmaScript.JSString

namespace ScenarioRules

/-- A slice from a place that isn't negative to another, as the characters from its start, as many as its end less its start. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, show ¬ a < 0 by omega, show ¬ b < 0 by omega, ite_false]
  simp only [String.toList_ofList]
  have hL : s.toList.length = s.length := String.length_toList
  rcases Nat.lt_or_ge s.length a.toNat with h1 | h1
  · rw [show (min (s.length : Int) a).toNat = s.length by omega]
    rw [List.drop_eq_nil_of_le (by omega), List.drop_eq_nil_of_le (by omega)]
    simp
  · rw [show (min (s.length : Int) a).toNat = a.toNat by omega]
    rcases Nat.lt_or_ge s.length b.toNat with h2 | h2
    · rw [show (min (s.length : Int) b).toNat = s.length by omega]
      rw [List.take_of_length_le (by simp; omega), List.take_of_length_le (by simp; omega)]
    · rw [show (min (s.length : Int) b).toNat = b.toNat by omega]

theorem string_eq_of_toList (a b : String) (h : a.toList = b.toList) : a = b := by
  simpa using congrArg String.ofList h

/-- A slice of a text that holds characters isn't empty. -/
theorem slice_ne_empty (s : String) (a b : Nat) (hab : a < b) (hb : b ≤ s.length) : JSString.slice s a b ≠ "" := by
  intro h
  have := congrArg String.length h
  rw [← String.length_toList, slice_toList] at this <;> try omega
  simp only [Int.toNat_natCast, List.length_take, List.length_drop, String.length_toList, String.length_empty] at this
  omega

/-- Where a link's target ends: at or after where it starts, and inside the text. -/
theorem targetEnd_bounds (s : String) (n : Nat) : ∀ f, s.length - f = n →
    f ≤ Pure.targetEnd s f ∧ (f ≤ s.length → Pure.targetEnd s f ≤ s.length) := by
  induction n with
  | zero =>
    intro f hf
    unfold Pure.targetEnd
    simp only [show f ≥ s.length by omega, true_or, ite_true]
    omega
  | succ n ih =>
    intro f hf
    unfold Pure.targetEnd
    split_ifs
    · omega
    · have := ih (f + 1) (by omega)
      omega

/-- Where a trimmed line starts: between where it starts and where it ends. -/
theorem trimmedStart_bounds (s : String) (n : Nat) : ∀ f t, t - f = n → f ≤ t →
    f ≤ Pure.trimmedStart s f t ∧ Pure.trimmedStart s f t ≤ t := by
  induction n with
  | zero =>
    intro f t hn hft
    unfold Pure.trimmedStart
    simp only [show f ≥ t by omega, true_or, ite_true]
    omega
  | succ n ih =>
    intro f t hn hft
    unfold Pure.trimmedStart
    split_ifs
    · omega
    · have := ih (f + 1) t (by omega) (by omega)
      omega

/-- Where a trimmed line ends: between where it starts and where it ends. -/
theorem trimmedEnd_bounds (s : String) (f : Nat) (n : Nat) : ∀ t, t = n → f ≤ t →
    f ≤ Pure.trimmedEnd s f t ∧ Pure.trimmedEnd s f t ≤ t := by
  induction n with
  | zero =>
    intro t hn hft
    unfold Pure.trimmedEnd
    simp only [show t ≤ f by omega, true_or, ite_true]
    omega
  | succ n ih =>
    intro t hn hft
    unfold Pure.trimmedEnd
    split_ifs
    · omega
    · have := ih (t - 1) (by omega) (by omega)
      omega

/-- A text that holds a word at a place holds the word's first character there. -/
theorem holds_first (text w : String) (a : Nat) (h : Pure.holdsAt text a w = true) (hw : 0 < w.length) :
    JSString.slice text a (a + 1) = JSString.slice w 0 1 := by
  unfold Pure.holdsAt at h
  have h1 := congrArg String.toList (of_decide_eq_true h)
  apply string_eq_of_toList
  rw [slice_toList _ _ _ (by omega) (by omega)] at h1
  rw [slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast, Int.toNat_zero, List.drop_zero] at h1 ⊢
  rw [show ((a : Int) + 1).toNat - a = 1 by omega, show ((1 : Int)).toNat - 0 = 1 by rfl]
  rw [show ((a : Int) + (w.length : Int)).toNat - a = w.length by omega] at h1
  rw [← h1, List.take_take]
  congr 1
  omega

/-- A line that starts with a word holds it, and inside the line. -/
theorem holdsWithin_holds (text w : String) (a e : Nat) (h : Pure.holdsWithin text a e w = true) :
    Pure.holdsAt text a w = true ∧ a + w.length ≤ e := by
  unfold Pure.holdsWithin at h
  simp only [decide_eq_true_eq] at h
  exact ⟨h.2, h.1⟩

/-- A Feature line starts with F. -/
theorem feature_first (text : String) (a e : Nat) (h : Pure.holdsWithin text a e "Feature:" = true) :
    JSString.slice text a (a + 1) = "F" := by
  rw [holds_first text "Feature:" a (holdsWithin_holds text _ a e h).1 (by decide)]; decide

/-- A scenario's keyword starts with S or E. -/
theorem keyword_first (text : String) (a e : Nat) (h : 0 < Pure.scenarioKeyword text a e) :
    JSString.slice text a (a + 1) = "S" ∨ JSString.slice text a (a + 1) = "E" := by
  unfold Pure.scenarioKeyword at h
  split_ifs at h with h1 h2 h3 h4
  · exact Or.inl (by rw [holds_first text _ a (holdsWithin_holds text _ a e h1).1 (by decide)]; decide)
  · exact Or.inl (by rw [holds_first text _ a (holdsWithin_holds text _ a e h2).1 (by decide)]; decide)
  · exact Or.inl (by rw [holds_first text _ a (holdsWithin_holds text _ a e h3).1 (by decide)]; decide)
  · exact Or.inr (by rw [holds_first text _ a (holdsWithin_holds text _ a e h4).1 (by decide)]; decide)
  · simp at h

/-- Where a line break is first found: between where the search starts and where it ends. -/
theorem lineBreakAt_bounds (s : String) (n : Nat) : ∀ f t, t - f = n → f ≤ t →
    f ≤ Pure.lineBreakAt s f t ∧ Pure.lineBreakAt s f t ≤ t := by
  induction n with
  | zero =>
    intro f t hn hft
    unfold Pure.lineBreakAt
    simp only [show f ≥ t by omega, true_or, ite_true]
    omega
  | succ n ih =>
    intro f t hn hft
    unfold Pure.lineBreakAt
    split_ifs
    · omega
    · have := ih (f + 1) t (by omega) (by omega)
      omega

/-- A scenario's keyword lies inside its line. -/
theorem keyword_le (text : String) (a e : Nat) (h : 0 < Pure.scenarioKeyword text a e) :
    a + Pure.scenarioKeyword text a e ≤ e := by
  unfold Pure.scenarioKeyword at h ⊢
  split_ifs at h ⊢ with h1 h2 h3 h4
  · have := (holdsWithin_holds text _ a e h1).2; rw [show ("Scenario:" : String).length = 9 by decide] at this; exact this
  · have := (holdsWithin_holds text _ a e h2).2; rw [show ("Scenario Outline:" : String).length = 17 by decide] at this; exact this
  · have := (holdsWithin_holds text _ a e h3).2; rw [show ("Scenario Template:" : String).length = 18 by decide] at this; exact this
  · have := (holdsWithin_holds text _ a e h4).2; rw [show ("Example:" : String).length = 8 by decide] at this; exact this
  · simp at h

/-- Where a scenario's title is searched for a line break, the search ends inside its line. -/
theorem scenario_break_le (text : String) (a e : Nat) (h : 0 < Pure.scenarioKeyword text a e) :
    Pure.lineBreakAt text (Pure.trimmedStart text (a + Pure.scenarioKeyword text a e) e) e ≤ e := by
  have h1 := keyword_le text a e h
  have h2 := trimmedStart_bounds text _ (a + Pure.scenarioKeyword text a e) e rfl h1
  exact (lineBreakAt_bounds text _ _ e rfl h2.2).2

/-- An array a value is pushed on keeps what it held before. -/
theorem push_lt {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k < a.size) : (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

/-- The value pushed on an array is its last. -/
theorem push_at {α : Type} [Inhabited α] (a : Array α) (x : α) : (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

end ScenarioRules
