import «unit-rules.types»

/-!
Lemmas for the proofs of `unit-rules.ts`.
-/

namespace UnitRules

theorem moduleWordsPrefix_zero (name : String) : Pure.moduleWordsPrefix name 0 = "" := by
  rw [Pure.moduleWordsPrefix]; simp

theorem moduleWordsPrefix_succ (name : String) (n : Nat) :
    Pure.moduleWordsPrefix name (n + 1) =
      if Pure.isModuleChar (JSString.slice name n (n + 1)) = false then Pure.moduleWordsPrefix name n
      else Pure.moduleWordsPrefix name n ++
        (if n = 0 ∨ Pure.isModuleChar (JSString.slice name ((n : Int) - 1) n) = false
          then Pure.capitalOf (JSString.slice name n (n + 1)) else JSString.slice name n (n + 1)) := by
  rw [Pure.moduleWordsPrefix]
  have h2 : (n : Int) + 1 - 2 = (n : Int) - 1 := by omega
  have h3 : ((n + 1 : Nat) : Int) = (n : Int) + 1 := by omega
  simp only [Nat.add_one_ne_zero, ↓reduceIte, h3]
  by_cases hc : Pure.isModuleChar (JSString.slice name n (n + 1)) = true
  · simp [hc, h2]
  · simp [hc]

/-- Two indices that are each the first place `P` holds, or `n` when it holds nowhere before `n`, are the same index. -/
theorem first_index_unique (P : Nat → Prop) (n k₁ k₂ : Nat) (h₁ : k₁ ≤ n) (h₂ : k₂ ≤ n)
    (c₁ : k₁ = n ∨ P k₁) (c₂ : k₂ = n ∨ P k₂) (a₁ : ∀ j < k₁, ¬ P j) (a₂ : ∀ j < k₂, ¬ P j) : k₁ = k₂ := by
  rcases Nat.lt_trichotomy k₁ k₂ with h | h | h
  · exfalso
    rcases c₁ with c | c
    · omega
    · exact a₂ k₁ h c
  · exact h
  · exfalso
    rcases c₂ with c | c
    · omega
    · exact a₁ k₂ h c

/-- How many UTF-16 code units a character takes: one up to U+FFFF, two past it. -/
def codeUnits (c : Char) : Int := if c.val ≤ 0xFFFF then 1 else 2

/-- `JSString.slice` from a natural index to an end that isn't negative, as the generated code calls it. -/
theorem slice_nat (w : String) (i : Nat) (j : Int) (hj : 0 ≤ j) :
    JSString.slice w i j = String.ofList ((w.toList.drop i).take (j.toNat - i)) := by
  have hi0 : ¬ ((i : Int) < 0) := by omega
  have hj0 : ¬ (j < 0) := by omega
  simp only [JSString.slice, hi0, hj0, ↓reduceIte]
  congr 1
  rcases Nat.le_total i w.length with h | h
  · have hlo : (min (w.length : Int) (i : Int)).toNat = i := by omega
    rw [hlo, List.take_eq_take_iff, List.length_drop, String.length_toList]
    omega
  · have hlo : (min (w.length : Int) (i : Int)).toNat = w.length := by omega
    rw [hlo, List.drop_eq_nil_of_le (Nat.le_of_eq String.length_toList),
      List.drop_eq_nil_of_le (by rw [String.length_toList]; exact h)]
    simp

theorem slice_prev (t : String) (n : Nat) :
    JSString.slice t (↑(n + 1) - 1) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  have h : ((↑(n + 1) : Int) - 1) = ↑n := by omega
  rw [h, slice_nat t n _ (by omega)]
  have h2 : ((↑(n + 1) : Int).toNat - n) = 1 := by omega
  rw [h2, List.take_one, List.head?_drop]

theorem unitWidth_char (c : Char) : Pure.unitWidth (String.ofList [c]) = codeUnits c := by
  have h : (String.ofList [c] > "\uFFFF") ↔ ¬ c.val ≤ 0xFFFF := by
    show "\uFFFF" < String.ofList [c] ↔ _
    rw [String.lt_iff]
    simp [List.cons_lt_cons_iff, Char.lt_def]
  unfold Pure.unitWidth codeUnits
  by_cases hc : c.val ≤ 0xFFFF
  · have : ¬ (String.ofList [c] > "\uFFFF") := by rw [h]; exact not_not.mpr hc
    simp only [this, hc, ite_false, ite_true]
  · have : (String.ofList [c] > "\uFFFF") := by rw [h]; exact hc
    simp only [this, hc, ite_false, ite_true]

/-- `widthOf` counts each character's UTF-16 code units, as JavaScript's `length` counts a string. -/
theorem widthOf_eq (t : String) (n : Nat) (h : n ≤ t.length) :
    Pure.widthOf t n = ((t.toList.take n).map codeUnits).sum := by
  induction n with
  | zero => simp [Pure.widthOf]
  | succ n ih =>
    rw [Pure.widthOf]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    have hlt : n < t.toList.length := by rw [String.length_toList]; omega
    rw [ih (by omega), slice_prev, List.getElem?_eq_getElem hlt]
    simp only [Option.toList_some, unitWidth_char]
    rw [List.take_add_one, List.getElem?_eq_getElem hlt, List.map_append, List.sum_append]
    simp

/-- One step of the rule, as the loop that reads it takes it. -/
theorem locationRangeFrom_ge (t : String) (p : Nat) (d : Bool) (h : ¬ p < t.length) :
    Pure.locationRangeFrom t p d = d := by
  rw [Pure.locationRangeFrom]; simp [Nat.le_of_not_lt h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem locationRangeFrom_lt (t : String) (p : Nat) (d : Bool) (h : p < t.length) :
    Pure.locationRangeFrom t p d =
      if Pure.isLocationDigit (JSString.slice t p (p + 1)) = true then Pure.locationRangeFrom t (p + 1) true
      else if (d && (decide (JSString.slice t p (p + 1) = "-") || decide (JSString.slice t p (p + 1) = ":"))) = true
        then Pure.locationRangeFrom t (p + 1) false else false := by
  rw [Pure.locationRangeFrom]; simp [Nat.not_le.mpr h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem locationAnchorFrom_ge (t : String) (p : Nat) (s : Int) (h : ¬ p < t.length) :
    Pure.locationAnchorFrom t p s = (decide (s = 1) || decide (s = 4)) := by
  rw [Pure.locationAnchorFrom]; simp [Nat.le_of_not_lt h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem locationAnchorFrom_lt (t : String) (p : Nat) (s : Int) (h : p < t.length) :
    Pure.locationAnchorFrom t p s =
      if Pure.isLocationDigit (JSString.slice t p (p + 1)) = true then Pure.locationAnchorFrom t (p + 1) (if s ≤ 1 then 1 else 4)
      else if (decide (JSString.slice t p (p + 1) = "-") && decide (s = 1)) = true then Pure.locationAnchorFrom t (p + 1) 2
      else if (decide (JSString.slice t p (p + 1) = "L") && decide (s = 2)) = true then Pure.locationAnchorFrom t (p + 1) 3
      else false := by
  rw [Pure.locationAnchorFrom]; simp [Nat.not_le.mpr h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem lastDotIn_succ (t : String) (n : Nat) :
    Pure.lastDotIn t (n + 1) = if JSString.slice t n (n + 1) = "." then (n : Int) else Pure.lastDotIn t n := by
  rw [Pure.lastDotIn]; simp

/-- One step of the rule, as the loop that reads it takes it. -/
theorem lastNameStart_succ (t : String) (n : Nat) :
    Pure.lastNameStart t (n + 1) = if JSString.slice t n (n + 1) = "/" then (n : Int) + 1 else Pure.lastNameStart t n := by
  rw [Pure.lastNameStart]; simp

/-- One step of the rule, as the loop that reads it takes it. -/
theorem mentionsFrom_lt (t q : String) (p : Nat) (h : p < t.length) :
    Pure.mentionsFrom t q p = (decide (JSString.slice t p (p + q.length) = q) || Pure.mentionsFrom t q (p + 1)) := by
  rw [Pure.mentionsFrom]; by_cases hs : JSString.slice t p (p + q.length) = q <;> simp [hs, Nat.not_le.mpr h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem mentionsFrom_ge (t q : String) (p : Nat) (h : ¬ p < t.length) :
    Pure.mentionsFrom t q p = decide (JSString.slice t p (p + q.length) = q) := by
  rw [Pure.mentionsFrom]; by_cases hs : JSString.slice t p (p + q.length) = q <;> simp [hs, Nat.le_of_not_lt h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem keyEnd_pos (k : String) (n : Nat) (h : 0 < n) :
    Pure.keyEnd k n = if JSString.slice k ((n : Int) - 1) n = "/" then Pure.keyEnd k (n - 1) else n := by
  rw [Pure.keyEnd]; simp [Nat.pos_iff_ne_zero.mp h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem startsAnyFrom_lt (s : String) (ps : Array String) (j : Nat) (h : j < ps.size) :
    Pure.startsAnyFrom s ps j = (decide (JSString.slice ps[j]! 0 s.length = s) || Pure.startsAnyFrom s ps (j + 1)) := by
  rw [Pure.startsAnyFrom]; by_cases hs : JSString.slice ps[j]! 0 s.length = s <;> simp [hs, Nat.not_le.mpr h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem startsAnyFrom_ge (s : String) (ps : Array String) (j : Nat) (h : ¬ j < ps.size) :
    Pure.startsAnyFrom s ps j = false := by
  rw [Pure.startsAnyFrom]; simp [Nat.le_of_not_lt h]

/-- One step of the rule, as the loop that reads it takes it. -/
theorem widthOf_succ (t : String) (n : Nat) :
    Pure.widthOf t (n + 1) = Pure.widthOf t n + Pure.unitWidth (JSString.slice t n (n + 1)) := by
  rw [Pure.widthOf]; simp

end UnitRules
