import «promise-rules.types»
import LemmaScript.JSString

/-! Facts about reading an array after a `push`, which the proofs of the reading rule's loops need. -/

namespace PromiseRules

/-- The generated Lean writes a cast from `Nat` to `Int` as `NatCast.natCast`, which `omega` doesn't read as a cast;
this states it as the `↑` that `omega` does. -/
theorem natCast_eq_cast (k : Nat) : (@NatCast.natCast Int instNatCastInt k) = (k : Int) := rfl

theorem push_get_lt {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  have h' : k < (a.push x).size := by simp; omega
  rw [getElem!_pos (a.push x) k h', getElem!_pos a k h]
  exact Array.getElem_push_lt h

theorem push_get_size {α : Type} [Inhabited α] (a : Array α) (x : α) : (a.push x)[a.size]! = x := by
  simp

theorem push_get_eq {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k = a.size) :
    (a.push x)[k]! = x := by
  subst h; exact push_get_size a x

/-- A share of words larger than the best so far is larger than every share the best so far was at least: shares
compared as `A / P` against `C / R` by cross-multiplying, with every pool at least 1. -/
theorem share_step (A P B Q C R : Int) (hP : 1 ≤ P) (hQ : 1 ≤ Q) (hR : 1 ≤ R) (h1 : A * Q ≤ B * P)
    (h2 : B * R < C * Q) : A * R < C * P := by
  have e1 : A * Q * R ≤ B * P * R := Int.mul_le_mul_of_nonneg_right h1 (by omega)
  have e2 : B * R * P < C * Q * P := Int.mul_lt_mul_of_pos_right h2 (by omega)
  have e3 : A * R * Q < C * P * Q :=
    calc A * R * Q = A * Q * R := by rw [Int.mul_assoc, Int.mul_comm R Q, ← Int.mul_assoc]
      _ ≤ B * P * R := e1
      _ = B * R * P := by rw [Int.mul_assoc, Int.mul_comm P R, ← Int.mul_assoc]
      _ < C * Q * P := e2
      _ = C * P * Q := by rw [Int.mul_assoc, Int.mul_comm Q P, ← Int.mul_assoc]
  exact Int.lt_of_mul_lt_mul_right e3 (by omega)

theorem isSpaceIn_iff (spaces c : String) :
    Pure.isSpaceIn spaces c = true ↔ c.length = 1 ∧ 0 ≤ JSString.indexOf spaces c := by
  unfold Pure.isSpaceIn; simp

theorem isWordChar_iff (c : String) :
    Pure.isWordChar c = true ↔ c.length = 1 ∧ ("A" ≤ c ∧ c ≤ "Z" ∨ "a" ≤ c ∧ c ≤ "z" ∨ "0" ≤ c ∧ c ≤ "9" ∨ c = "_") := by
  unfold Pure.isWordChar; simp

/-- A slice from a start and an end that aren't negative takes the characters between them. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  unfold JSString.slice
  simp only [show ¬ a < 0 by omega, show ¬ b < 0 by omega, ite_false, String.toList_ofList, ← String.length_toList]
  generalize s.toList = l
  by_cases hal : a ≤ l.length
  · rw [min_eq_right hal]
    by_cases hbl : b ≤ l.length
    · rw [min_eq_right hbl]
    · rw [min_eq_left (by omega)]
      have h1 : (List.drop a.toNat l).length ≤ (l.length : Int).toNat - a.toNat := by simp
      have h2 : (List.drop a.toNat l).length ≤ b.toNat - a.toNat := by simp; omega
      rw [List.take_of_length_le h1, List.take_of_length_le h2]
  · rw [min_eq_left (by omega : (l.length : Int) ≤ a)]
    have h1 : l.length ≤ a.toNat := by omega
    rw [List.drop_eq_nil_of_le (by simp), List.drop_eq_nil_of_le h1]
    simp

theorem eq_iff_toList (x y : String) : x = y ↔ x.toList = y.toList := by
  constructor
  · intro h; rw [h]
  · intro h; exact String.toList_inj.mp h

/-- A line that opens with two given characters holds them as its first and second. -/
theorem prefix2 (s : String) (a b : Char) (h : JSString.slice s 0 2 = String.ofList [a, b]) :
    2 ≤ s.length ∧ JSString.slice s 0 1 = String.ofList [a] ∧ JSString.slice s 1 2 = String.ofList [b] := by
  rw [eq_iff_toList, slice_toList s 0 2 (by omega) (by omega)] at h
  simp at h
  rw [eq_iff_toList, slice_toList s 0 1 (by omega) (by omega), eq_iff_toList, slice_toList s 1 2 (by omega) (by omega)]
  rw [← String.length_toList]
  rcases hs : s.toList with _ | ⟨c0, _ | ⟨c1, rest⟩⟩ <;> rw [hs] at h <;> simp_all

/-- A line that opens with `//@` opens with `//`. -/
theorem prefix3 (s : String) (h : JSString.slice s 0 3 = "//@") : 3 ≤ s.length ∧ JSString.slice s 0 2 = "//" := by
  rw [eq_iff_toList, slice_toList s 0 3 (by omega) (by omega)] at h
  simp at h
  rw [eq_iff_toList, slice_toList s 0 2 (by omega) (by omega), ← String.length_toList]
  rcases hs : s.toList with _ | ⟨c0, _ | ⟨c1, _ | ⟨c2, rest⟩⟩⟩ <;> rw [hs] at h <;> simp_all

end PromiseRules
