import «part-rules.types»

/-! What the proofs of the part rules need: `partBytes` past one more part number, `partsFrom` one step at a time, and
`partsFrom` and `partBytes` as structural recursions on a count of steps, so a SPOT's concrete case is decided. -/

namespace PartRules

/-- Past the end of the names, the sizes or the parts, a part holds no more bytes. -/
theorem partBytes_end (names : Array String) (sizes parts : Array Int) (p : Int) (k : Nat)
    (h : names.size ≤ k ∨ sizes.size ≤ k ∨ parts.size ≤ k) : Pure.partBytes names sizes parts p k = 0 := by
  rw [Pure.partBytes]
  rcases h with h | h | h <;> simp [h]

/-- Inside the names, the sizes and the parts, a part's bytes are the file at `k`'s, if it is in the part, then the rest's. -/
theorem partBytes_step (names : Array String) (sizes parts : Array Int) (p : Int) (k : Nat)
    (hn : k < names.size) (hs : k < sizes.size) (hp : k < parts.size) :
    Pure.partBytes names sizes parts p k =
      (if ¬ Pure.ridesFirst names[k]! = true ∧ parts[k]! = p then sizes[k]! else 0) + Pure.partBytes names sizes parts p (k + 1) := by
  rw [Pure.partBytes]
  simp [Nat.not_le.mpr hn, Nat.not_le.mpr hs, Nat.not_le.mpr hp]

/-- One more file's part, at the end of the parts so far: each part's bytes grow by that file's size, if it splits by
size and goes in that part. -/
theorem partBytes_append (names : Array String) (sizes parts : Array Int) (p x : Int)
    (hn : parts.size < names.size) (hs : parts.size < sizes.size) :
    ∀ k : Nat, k ≤ parts.size → Pure.partBytes names sizes (parts ++ #[x]) p k =
      Pure.partBytes names sizes parts p k +
        (if ¬ Pure.ridesFirst names[parts.size]! = true ∧ x = p then sizes[parts.size]! else 0) := by
  intro k hk
  induction h : parts.size - k generalizing k with
  | zero =>
    have hke : k = parts.size := by omega
    subst hke
    rw [partBytes_step names sizes (parts ++ #[x]) p parts.size hn hs (by simp),
      partBytes_end names sizes (parts ++ #[x]) p (parts.size + 1) (Or.inr (Or.inr (by simp))),
      partBytes_end names sizes parts p parts.size (Or.inr (Or.inr (le_refl _)))]
    have hx : (parts ++ #[x])[parts.size]! = x := by
      rw [getElem!_pos (parts ++ #[x]) parts.size (by simp)]
      simp
    rw [hx]
    omega
  | succ n ih =>
    have hkl : k < parts.size := by omega
    rw [partBytes_step names sizes (parts ++ #[x]) p k (by omega) (by omega) (by simp; omega),
      partBytes_step names sizes parts p k (by omega) (by omega) hkl,
      ih (k + 1) (by omega) (by omega)]
    have hx : (parts ++ #[x])[k]! = parts[k]! := by
      rw [getElem!_pos (parts ++ #[x]) k (by simp; omega), getElem!_pos parts k hkl]
      simp [Array.getElem_push_lt hkl]
    rw [hx]
    omega

/-- Past the end of the names or the sizes, no file is left to place. -/
theorem partsFrom_end (names : Array String) (sizes : Array Int) (budget : Int) (i : Nat) (part used : Int) (held : Bool)
    (h : names.size ≤ i ∨ sizes.size ≤ i) : Pure.partsFrom names sizes budget i part used held = #[] := by
  rw [Pure.partsFrom]
  rcases h with h | h <;> simp [h]

/-- One file's part, then the rest's, by the split's rule. -/
theorem partsFrom_step (names : Array String) (sizes : Array Int) (budget : Int) (i : Nat) (part used : Int) (held : Bool)
    (hn : i < names.size) (hs : i < sizes.size) :
    Pure.partsFrom names sizes budget i part used held =
      if Pure.ridesFirst names[i]! = true then #[0] ++ Pure.partsFrom names sizes budget (i + 1) part used held
      else if held = true ∧ used + sizes[i]! > budget then
        #[part + 1] ++ Pure.partsFrom names sizes budget (i + 1) (part + 1) sizes[i]! true
      else #[part] ++ Pure.partsFrom names sizes budget (i + 1) part (used + sizes[i]!) true := by
  rw [Pure.partsFrom]
  simp [Nat.not_le.mpr hn, Nat.not_le.mpr hs]

/-- `partsFrom`, by structural recursion on a count of steps, which a SPOT's concrete case can be decided with. -/
def partsCount (names : Array String) (sizes : Array Int) (budget : Int) : Nat → Nat → Int → Int → Bool → Array Int
  | 0, _, _, _, _ => #[]
  | count + 1, i, part, used, held =>
    if i ≥ names.size ∨ i ≥ sizes.size then #[]
    else if Pure.ridesFirst names[i]! = true then #[0] ++ partsCount names sizes budget count (i + 1) part used held
    else if held = true ∧ used + sizes[i]! > budget then
      #[part + 1] ++ partsCount names sizes budget count (i + 1) (part + 1) sizes[i]! true
    else #[part] ++ partsCount names sizes budget count (i + 1) part (used + sizes[i]!) true

theorem partsFrom_count (names : Array String) (sizes : Array Int) (budget : Int) :
    ∀ count i part used held, names.size ≤ i + count →
      Pure.partsFrom names sizes budget i part used held = partsCount names sizes budget count i part used held := by
  intro count
  induction count with
  | zero =>
    intro i part used held h
    rw [partsFrom_end names sizes budget i part used held (Or.inl (by omega))]
    rfl
  | succ n ih =>
    intro i part used held h
    by_cases hi : i ≥ names.size ∨ i ≥ sizes.size
    · rw [partsFrom_end names sizes budget i part used held hi]
      simp [partsCount, hi]
    · have hn : i < names.size := by omega
      have hs : i < sizes.size := by omega
      rw [partsFrom_step names sizes budget i part used held hn hs]
      simp only [partsCount, hi, ite_false]
      rw [ih (i + 1) part used held (by omega), ih (i + 1) (part + 1) sizes[i]! true (by omega),
        ih (i + 1) part (used + sizes[i]!) true (by omega)]

/-- `partBytes`, by structural recursion on a count of steps. -/
def bytesCount (names : Array String) (sizes parts : Array Int) (p : Int) : Nat → Nat → Int
  | 0, _ => 0
  | count + 1, k =>
    if k ≥ names.size ∨ k ≥ sizes.size ∨ k ≥ parts.size then 0
    else (if ¬ Pure.ridesFirst names[k]! = true ∧ parts[k]! = p then sizes[k]! else 0) + bytesCount names sizes parts p count (k + 1)

theorem partBytes_count (names : Array String) (sizes parts : Array Int) (p : Int) :
    ∀ count k, names.size ≤ k + count → Pure.partBytes names sizes parts p k = bytesCount names sizes parts p count k := by
  intro count
  induction count with
  | zero =>
    intro k h
    rw [partBytes_end names sizes parts p k (Or.inl (by omega))]
    rfl
  | succ n ih =>
    intro k h
    by_cases hk : k ≥ names.size ∨ k ≥ sizes.size ∨ k ≥ parts.size
    · rw [partBytes_end names sizes parts p k hk]
      simp [bytesCount, hk]
    · rw [partBytes_step names sizes parts p k (by omega) (by omega) (by omega)]
      simp only [bytesCount, hk, ite_false]
      rw [ih (k + 1) (by omega)]

/-- The parts so far, one more appended: the earlier ones are unchanged. -/
theorem get_push_lt (parts : Array Int) (x : Int) (j : Nat) (h : j < parts.size) : (parts ++ #[x])[j]! = parts[j]! := by
  rw [getElem!_pos (parts ++ #[x]) j (by simp; omega), getElem!_pos parts j h]
  simp [Array.getElem_push_lt h]

/-- The parts so far, one more appended: it is last. -/
theorem get_push_eq (parts : Array Int) (x : Int) : (parts ++ #[x])[parts.size]! = x := by
  rw [getElem!_pos (parts ++ #[x]) parts.size (by simp)]
  simp

/-- A list that is one part, then a rest: its first is that part, and every later one is the rest's. -/
theorem get_cons_zero (rest : Array Int) (x : Int) : (#[x] ++ rest)[0]! = x := by
  rw [getElem!_pos (#[x] ++ rest) 0 (by simp)]
  simp

theorem get_cons_succ (rest : Array Int) (x : Int) (j : Nat) (h : j < rest.size) : (#[x] ++ rest)[j + 1]! = rest[j]! := by
  rw [getElem!_pos (#[x] ++ rest) (j + 1) (by simp; omega), getElem!_pos rest j h]
  simp [Array.getElem_append_right]

/-- The loop's parts so far agree with the split's, one more file on: the next part is the one the split's rule gives. -/
theorem prefix_step (P0 Pi parts : Array Int) (i : Nat) (x : Int)
    (h2 : parts.size = i) (h3 : ∀ j < i, parts[j]! = P0[j]!)
    (h4 : ∀ j < Pi.size, Pi[j]! = P0[i + j]!) (hpos : 0 < Pi.size) (hx : Pi[0]! = x) :
    ∀ j < i + 1, (parts ++ #[x])[j]! = P0[j]! := by
  intro j hj
  rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hlt | heq
  · rw [get_push_lt parts x j (by omega)]
    exact h3 j hlt
  · subst heq
    have e := get_push_eq parts x
    rw [h2] at e
    rw [e, ← hx, h4 0 hpos, Nat.add_zero]

/-- The split's parts from the next file on are the rest of the split's parts from this one. -/
theorem suffix_step (P0 Pi Pn : Array Int) (i : Nat) (x : Int)
    (h4 : ∀ j < Pi.size, Pi[j]! = P0[i + j]!) (heq : Pi = #[x] ++ Pn) :
    ∀ j < Pn.size, Pn[j]! = P0[i + 1 + j]! := by
  intro j hj
  have h := h4 (j + 1) (by rw [heq]; simp; omega)
  rw [heq, get_cons_succ Pn x j hj] at h
  rw [h]
  congr 1
  omega

/-- A part's bytes, one more file's part appended. -/
theorem bytes_push (names : Array String) (sizes parts : Array Int) (p x : Int)
    (hn : parts.size < names.size) (hs : parts.size < sizes.size) :
    Pure.partBytes names sizes (parts ++ #[x]) p 0 =
      Pure.partBytes names sizes parts p 0 +
        (if ¬ Pure.ridesFirst names[parts.size]! = true ∧ x = p then sizes[parts.size]! else 0) :=
  partBytes_append names sizes parts p x hn hs 0 (Nat.zero_le _)

/-- Past the end of the parts so far, no part holds a byte. -/
theorem bytes_empty (names : Array String) (sizes : Array Int) (p : Int) : Pure.partBytes names sizes #[] p 0 = 0 :=
  partBytes_end names sizes #[] p 0 (Or.inr (Or.inr (by simp)))

/-- The generated code's cast of a natural number to an integer, as the cast Lean's lemmas and omega read. -/
theorem natCast_eq (p : Nat) : (@NatCast.natCast Int instNatCastInt p) = (p : Int) := rfl

/-- Two lists of parts that agree in length and at every place are the same list. -/
theorem eq_of_parts (a b : Array Int) (n : Nat) (h1 : a.size = n) (h2 : ∀ j < n, a[j]! = b[j]!) (h3 : b.size = n) :
    a = b := by
  apply Array.ext (by omega)
  intro j ha hb
  have := h2 j (by omega)
  rw [getElem!_pos a j ha, getElem!_pos b j hb] at this
  exact this

/-- The split's parts from the file at `i` on: one for each file from it to the end. -/
theorem partsFrom_size (names : Array String) (sizes : Array Int) (budget : Int) (h : sizes.size = names.size) :
    ∀ i part used held, i ≤ names.size → (Pure.partsFrom names sizes budget i part used held).size = names.size - i := by
  intro i
  induction h' : names.size - i generalizing i with
  | zero =>
    intro part used held hi
    rw [partsFrom_end names sizes budget i part used held (Or.inl (by omega))]
    simp
  | succ n ih =>
    intro part used held hi
    rw [partsFrom_step names sizes budget i part used held (by omega) (by omega)]
    split_ifs <;> simp [ih (i + 1) (by omega) _ _ _ (by omega)] <;> omega

/-- One element of the split's parts, as a contract names it: the element, or 0 past the end, which `[j]!` gives too. -/
theorem partFrom_eq (names : Array String) (sizes : Array Int) (budget : Int) (i : Nat) (part used : Int) (held : Bool)
    (j : Nat) : Pure.partFrom names sizes budget i part used held j = (Pure.partsFrom names sizes budget i part used held)[j]! := by
  unfold Pure.partFrom
  simp only []
  split_ifs with h
  · rfl
  · rw [getElem!_neg _ j h]; rfl

end PartRules
