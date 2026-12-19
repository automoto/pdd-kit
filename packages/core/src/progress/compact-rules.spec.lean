import «compact-rules.types»
import LemmaScript.JSString

/-! Lemmas for compact-rules.ts: the length of a name's first characters, read with slice, and the rows rowClear
reads. -/

namespace CompactRules

/-- Velvet's goals cast a count to an integer as NatCast.natCast; omega reads it as Nat.cast. -/
theorem natCast_eq (n : Nat) : (NatCast.natCast n : Int) = (n : Int) := rfl

/-- The first `n` characters of a string, as lsc writes `s.slice(0, n)`, are `n` characters long when it has that many. -/
theorem slice_prefix_length (s : String) (n : Int) (h0 : 0 ≤ n) (h : n ≤ s.length) :
    ((JSString.slice s 0 n).length : Int) = n := by
  unfold JSString.slice
  simp only [String.length_ofList, List.length_take, List.length_drop, String.length_toList]
  split_ifs <;> omega

/-- A row below the end of an array a row was appended to is the row it held before. -/
theorem append_get_lt {xs : Array Int} {x : Int} {i : Nat} (h : i < xs.size) : (xs ++ #[x])[i]! = xs[i]! := by
  have h' : i < (xs ++ #[x]).size := by simp; omega
  rw [getElem!_pos (xs ++ #[x]) i h', getElem!_pos xs i h, Array.getElem_append_left h]

/-- The row at the old end of an array a row was appended to is that row. -/
theorem append_get_at {xs : Array Int} {x : Int} {i : Nat} (h : i = xs.size) : (xs ++ #[x])[i]! = x := by
  subst h
  have h' : xs.size < (xs ++ #[x]).size := by simp
  rw [getElem!_pos (xs ++ #[x]) xs.size h']
  simp

/-- A row rowAt reads below an array's end is the element there. -/
theorem rowAt_lt {rows : Array Int} {k : Nat} (h : k < rows.size) : Pure.rowAt rows k = rows[k]! := by
  unfold Pure.rowAt; simp [h]

/-- A text textAt reads below an array's end is the element there. -/
theorem textAt_lt {texts : Array String} {k : Nat} (h : k < texts.size) : Pure.textAt texts k = texts[k]! := by
  unfold Pure.textAt; simp [h]

/-- Two hooks meet exactly when the first reaches the column before the second's. -/
theorem hooksMeet_iff (a k : Int) (text : String) (pitch : Int) :
    Pure.hooksMeet a k text pitch = true ↔ 2 + pitch * k - 1 ≤ 2 + pitch * a + 3 + text.length := by
  unfold Pure.hooksMeet; simp

/-- A row is clear for station k's hook exactly when none of the first `a` stations' hooks on it would overlap k's. -/
theorem rowClear_iff (rows : Array Int) (texts : Array String) (r k pitch : Int) (a : Nat) :
    Pure.rowClear rows texts r k pitch a = true ↔
      ∀ b < a, ¬(Pure.rowAt rows b = r ∧ Pure.hooksMeet b k (Pure.textAt texts b) pitch = true) := by
  induction a with
  | zero => rw [Pure.rowClear]; simp
  | succ n ih =>
    rw [Pure.rowClear]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel, decide_eq_true_eq, Bool.decide_and,
      Bool.and_eq_true, ih]
    constructor
    · rintro ⟨h1, h2⟩ b hb
      rcases Nat.lt_succ_iff_lt_or_eq.mp hb with hb | hb
      · exact h1 b hb
      · subst hb; simpa using h2
    · intro h
      refine ⟨fun b hb => h b (by omega), ?_⟩
      simpa using h n (by omega)

end CompactRules
