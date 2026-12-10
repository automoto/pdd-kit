import «depfile-names.types»
import LemmaScript.JSString

/-! Facts the proofs of Make's reading of a rule's names need: an index into an array one element longer, what the loop
knows of the character before its index, and how slices of a text join. -/

namespace DepfileNames

theorem push_get! {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) :
    (a.push x)[k]! = if k < a.size then a[k]! else if k = a.size then x else default := by
  by_cases h1 : k < a.size
  · simp [h1, getElem!_def, Array.getElem?_push, Nat.ne_of_lt h1]
  · by_cases h2 : k = a.size
    · subst h2; simp
    · simp [h1, h2, getElem!_def, Array.getElem?_push]

/-- What the loop knows of the character before `i`, stated at the index `p` before it. -/
theorem escaped_at (rule : String) (escapes : Array Bool) (escaped : Bool) (i : Nat)
    (h : 0 < i → (escaped = true ↔ JSString.slice rule (↑i - 1) ↑i = "\\" ∧ ¬escapes[i - 1]! = true)) :
    ∀ p : Nat, p + 1 = i → (escaped = true ↔ JSString.slice rule ↑p (↑p + 1) = "\\" ∧ ¬escapes[p]! = true) := by
  intro p hp
  subst hp
  have := h (by omega)
  simpa using this

theorem string_eq_of_toList (a b : String) (h : a.toList = b.toList) : a = b := by
  simpa using congrArg String.ofList h

/-- A slice with bounds that aren't negative is the characters from its start, as many as its end less its start. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  have hlt : ¬ a < 0 := by omega
  have hbt : ¬ b < 0 := by omega
  simp only [JSString.slice, hlt, hbt, ite_false, String.toList_ofList]
  -- Past the text's end both drops are empty, so a slice's clamped start and end read as the unclamped ones.
  have hd : List.drop (min (↑s.length : Int) a).toNat s.toList = List.drop a.toNat s.toList := by
    by_cases h : a ≤ (↑s.length : Int)
    · rw [min_eq_right h]
    · rw [min_eq_left (by omega), List.drop_eq_nil_of_le (by rw [String.length_toList]; omega),
        List.drop_eq_nil_of_le (by rw [String.length_toList]; omega)]
  rw [hd, List.take_eq_take_iff]
  simp only [List.length_drop, String.length_toList]
  omega

/-- A slice that starts where it ends is empty. -/
theorem slice_self (s : String) (a : Nat) : JSString.slice s a a = "" := by
  apply string_eq_of_toList
  rw [slice_toList s a a (by omega) (by omega)]
  simp

/-- Two slices that meet join into the slice from the first's start to the second's end. -/
theorem slice_append (s : String) (a b c : Nat) (hab : a ≤ b) (hbc : b ≤ c) :
    JSString.slice s a b ++ JSString.slice s b c = JSString.slice s a c := by
  apply string_eq_of_toList
  rw [String.toList_append, slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega),
    slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast]
  have hsplit : c - a = (b - a) + (c - b) := by omega
  rw [hsplit, List.take_add, List.drop_drop]
  congr 3
  omega

/-- The slice from the start to the end is the whole text. -/
theorem slice_full (s : String) : JSString.slice s 0 s.length = s := by
  apply string_eq_of_toList
  rw [slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast, List.drop_zero, Nat.sub_zero, Int.toNat_zero]
  exact List.take_of_length_le (by rw [String.length_toList])

/-- A one-character slice that isn't empty starts inside the text. -/
theorem lt_of_slice_ne_empty (s : String) (a : Nat) (h : JSString.slice s a (a + 1) ≠ "") : a < s.length := by
  by_contra hge
  apply h
  apply string_eq_of_toList
  rw [slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast, String.toList_empty]
  rw [List.drop_eq_nil_of_le (by rw [String.length_toList]; omega)]
  simp

/-- Which characters of `rule` a backslash escapes, read from the left: the character after a backslash no backslash
escapes. -/
def escRef (rule : String) : Nat → Bool
  | 0 => false
  | p + 1 => decide (JSString.slice rule p (p + 1) = "\\") && !escRef rule p

/-- The escapes ruleNames promises are exactly those read from the left. -/
theorem escapes_eq (rule : String) (r : RuleNames)
    (h2 : 0 < rule.length → r.escapes[0]! = false)
    (h3 : ∀ p : Nat, p + 1 < rule.length →
      (r.escapes[p + 1]! = true ↔ JSString.slice rule p (p + 1) = "\\" ∧ ¬r.escapes[p]! = true)) :
    ∀ p, p < rule.length → r.escapes[p]! = escRef rule p := by
  intro p
  induction p with
  | zero => intro h; simp [escRef, h2 h]
  | succ q ih =>
    intro h
    have hq := h3 q h
    have e := ih (by omega)
    simp only [escRef]
    rw [← e]
    by_cases hs : JSString.slice rule q (q + 1) = "\\"
    · cases hb : r.escapes[q + 1]! <;> cases hc : r.escapes[q]! <;> simp_all
    · cases hb : r.escapes[q + 1]! <;> simp_all

/-- Where a name ends before the rule's end, the character there separates names: a gap before the next name, or what
follows the last one. -/
theorem end_apart (rule : String) (r : RuleNames) (L : Nat)
    (h8 : ∀ k, k + 1 < r.names.size → r.spans[k]!.end < r.spans[k + 1]!.start ∧
      ∀ p, r.spans[k]!.end ≤ p → p < r.spans[k + 1]!.start →
        Pure.isBlank (JSString.slice rule p (p + 1)) = true ∧ ¬r.escapes[p]! = true)
    (h10 : 0 < r.names.size → ∀ p, r.spans[r.names.size - 1]!.end ≤ p → p < L →
      Pure.isBlank (JSString.slice rule p (p + 1)) = true ∧ ¬r.escapes[p]! = true ∨ r.dangling = true ∧ p + 1 = L)
    (k : Nat) (hk : k < r.names.size) (hl : r.spans[k]!.end < L) :
    Pure.isBlank (JSString.slice rule r.spans[k]!.end (r.spans[k]!.end + 1)) = true ∧
        ¬r.escapes[r.spans[k]!.end]! = true ∨ r.dangling = true ∧ r.spans[k]!.end + 1 = L := by
  by_cases h : k + 1 < r.names.size
  · exact Or.inl ((h8 k h).2 _ (Nat.le_refl _) (h8 k h).1)
  · have hk' : r.names.size - 1 = k := by omega
    exact h10 (by omega) r.spans[k]!.end (by simp [hk']) hl

end DepfileNames
