import «unpack-rules.types»

/-!
The facts the proofs of unpack-rules.ts use: what `lacksFrom` says of a string's characters, how it reads a string with
one more character, where `isDotDotAt` can hold, and when a part found by the scan is a plain name.
-/

namespace UnpackRules

/-- One character's slice is that character, under LemmaScript's slice, which clamps both bounds to the string. -/
theorem slice_one (s : String) (j : Nat) (h : j < s.toList.length) :
    JSString.slice s (↑j) (↑j + 1) = String.ofList [s.toList[j]] := by
  have hl : s.toList.length = s.length := String.length_toList
  have lo : (if (↑j : Int) < 0 then max 0 ((↑s.length : Int) + ↑j) else min (↑s.length : Int) ↑j).toNat = j := by
    split <;> omega
  have hi : (if (↑j : Int) + 1 < 0 then max 0 ((↑s.length : Int) + (↑j + 1)) else min (↑s.length : Int) (↑j + 1)).toNat =
      j + 1 := by
    split <;> omega
  unfold JSString.slice
  simp only [lo, hi, show j + 1 - j = 1 by omega, List.drop_eq_getElem_cons h]
  rfl

/-- `lacksFrom s x k` holds exactly when no character of `s` from `k` on is `x`. -/
theorem lacks_from (s x : String) (k : Nat) :
    Pure.lacksFrom s x k = true ↔ ∀ ch ∈ s.toList.drop k, String.ofList [ch] ≠ x := by
  induction h : s.length - k generalizing k with
  | zero =>
    have : s.toList.length ≤ k := by rw [String.length_toList]; omega
    rw [Pure.lacksFrom.eq_1]
    simp [show k ≥ s.length by omega, List.drop_eq_nil_of_le this]
  | succ n ih =>
    have hk : k < s.toList.length := by rw [String.length_toList]; omega
    rw [Pure.lacksFrom.eq_1, List.drop_eq_getElem_cons hk, slice_one s k hk]
    simp only [show ¬ k ≥ s.length by omega, ↓reduceIte, List.mem_cons, forall_eq_or_imp]
    by_cases hc : String.ofList [s.toList[k]] = x
    · simp [hc]
    · simp only [hc, ↓reduceIte, ne_eq, not_false_eq_true, true_and]
      exact ih (k + 1) (by omega)

theorem lacks_empty (x : String) : Pure.lacksFrom "" x 0 = true := by
  rw [lacks_from]
  simp

/-- A part with one more character of `name` lacks `x` when the part did and the character isn't `x`. -/
theorem lacks_append (p x name : String) (i : Nat) (h : i < name.length) (hp : Pure.lacksFrom p x 0 = true)
    (hc : JSString.slice name (↑i) (↑i + 1) ≠ x) : Pure.lacksFrom (p ++ JSString.slice name (↑i) (↑i + 1)) x 0 = true := by
  have hi : i < name.toList.length := by rw [String.length_toList]; exact h
  rw [lacks_from] at hp ⊢
  rw [slice_one name i hi] at hc ⊢
  simp only [List.drop_zero, String.toList_append, String.toList_ofList, List.mem_append, List.mem_singleton] at hp ⊢
  rintro ch (hm | rfl)
  · exact hp ch (by simpa using hm)
  · exact hc

/-- No `..` part starts at or past the name's end: there are no two characters there. -/
theorem dotDot_past_end (name : String) (k : Nat) (h : name.length ≤ k) : Pure.isDotDotAt name k = false := by
  have hs : JSString.slice name (↑k) (↑k + 2) = "" := by
    unfold JSString.slice
    have hl : name.toList.length = name.length := String.length_toList
    simp only [show ¬ ((↑k : Int) < 0) by omega, show ¬ ((↑k : Int) + 2 < 0) by omega, ↓reduceIte]
    have e : (min (↑name.length : Int) ↑k).toNat = name.length := by omega
    rw [e, List.drop_eq_nil_of_le (by omega)]
    simp
  unfold Pure.isDotDotAt
  simp [hs]

/-- A part the scan keeps is a plain name: not empty, `.` or `..`, and with no `/` or `\`. -/
theorem plain_of (part : String) (h : (decide ¬part = "" && decide ¬part = "." && decide ¬part = "..") = true)
    (hs : Pure.lacksFrom part "/" 0 = true) (hb : Pure.lacksFrom part "\\" 0 = true) : Pure.isPlainPart part = true := by
  unfold Pure.isPlainPart
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  simp [h.1.1, h.1.2, h.2, hs, hb]

/-- Pushing a plain part onto parts that are all plain leaves them all plain. -/
theorem push_plain (parts : Array String) (part : String) (h : ∀ j < parts.size, Pure.isPlainPart parts[j]! = true)
    (hp : Pure.isPlainPart part = true) : ∀ j < (parts.push part).size, Pure.isPlainPart (parts.push part)[j]! = true := by
  intro j hj
  simp only [Array.size_push] at hj
  rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hlt | rfl
  · rw [getElem!_pos (parts.push part) j (by simp; omega), Array.getElem_push_lt hlt, ← getElem!_pos parts j hlt]
    exact h j hlt
  · rw [getElem!_pos (parts.push part) parts.size (by simp), Array.getElem_push_eq]
    exact hp

/-- At a `/`, the part so far is kept when it names something, and a new part starts. -/
theorem kept_slash (name part : String) (i : Nat) (h : i < name.length) (hc : JSString.slice name (↑i) (↑i + 1) = "/") :
    Pure.keptFrom name i part = (if part ≠ "" ∧ part ≠ "." ∧ part ≠ ".." then #[part] else #[]) ++ Pure.keptFrom name (i + 1) "" := by
  rw [Pure.keptFrom.eq_1]
  simp [show ¬ i ≥ name.length by omega, hc]

/-- Any other character joins the part so far. -/
theorem kept_char (name part : String) (i : Nat) (h : i < name.length) (hc : ¬ JSString.slice name (↑i) (↑i + 1) = "/") :
    Pure.keptFrom name i part = Pure.keptFrom name (i + 1) (part ++ JSString.slice name (↑i) (↑i + 1)) := by
  rw [Pure.keptFrom.eq_1]
  simp [show ¬ i ≥ name.length by omega, hc]

/-- At the name's end, the last part is kept when it names something. -/
theorem kept_end (name part : String) (i : Nat) (h : name.length ≤ i) :
    Pure.keptFrom name i part = if part ≠ "" ∧ part ≠ "." ∧ part ≠ ".." then #[part] else #[] := by
  rw [Pure.keptFrom.eq_1]
  simp [show i ≥ name.length by omega]

/-- A name that doesn't start with `/` and has no `\` and no `..` part among its characters is one the rule accepts. -/
theorem accepted (name : String) (lead : ¬ JSString.slice name 0 1 = "/")
    (bs : ∀ k < name.length, ¬ JSString.slice name (↑k) (↑k + 1) = "\\")
    (dd : ∀ k < name.length, Pure.isDotDotAt name k = false) :
    ¬ JSString.slice name 0 1 = "/" ∧ (∀ k < name.length, ¬ JSString.slice name (↑k) (↑k + 1) = "\\") ∧
      ∀ (k : Nat), ¬ Pure.isDotDotAt name k = true := by
  refine ⟨lead, bs, fun k => ?_⟩
  by_cases hk : k < name.length
  · simp [dd k hk]
  · simp [dotDot_past_end name k (by omega)]

end UnpackRules
