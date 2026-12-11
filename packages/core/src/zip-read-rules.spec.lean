import «zip-read-rules.types»

/-!
The facts the proofs of zip-read-rules.ts use: how the search for the last end record steps and what it finds, how the
walk over an extra field's blocks steps, where the `k`th central directory header starts and how the walk over the
headers steps, and what pushing onto an array keeps.
-/

namespace ZipReadRules

/-- An end record at `e` lies in the tail whole. -/
theorem endsAt_fits (tail : Array Byte) (e : Nat) (h : Pure.endsAt tail e = true) : e + 22 ≤ tail.size := by
  unfold Pure.endsAt at h
  simp only [decide_eq_true_eq] at h
  exact h.1

/-- The search stops, with nothing found, once 22 bytes and `c` of comment no longer fit in the tail. -/
theorem lastEndFrom_stop (tail : Array Byte) (c : Nat) (h : tail.size < c + 22) :
    Pure.lastEndFrom tail c = tail.size := by
  rw [Pure.lastEndFrom]
  skip
  rw [if_pos (by omega)]

/-- One step of the search: the end record a comment of `c` bytes leaves room for, or the search with one byte more. -/
theorem lastEndFrom_step (tail : Array Byte) (c : Nat) (h : c + 22 ≤ tail.size) :
    Pure.lastEndFrom tail c =
      if Pure.endsAt tail (tail.size - 22 - c) = true then tail.size - 22 - c else Pure.lastEndFrom tail (c + 1) := by
  rw [Pure.lastEndFrom]
  skip
  rw [if_neg (by omega)]

/--
What the search from a comment of `c` bytes finds: a place in the tail or its end; an end record when it is a place; and
every end record with a comment of `c` bytes or more at or before it, which is then a place.
-/
theorem lastEndFrom_spec (tail : Array Byte) (c : Nat) :
    Pure.lastEndFrom tail c ≤ tail.size ∧
    (Pure.lastEndFrom tail c < tail.size → Pure.endsAt tail (Pure.lastEndFrom tail c) = true) ∧
    (∀ e : Nat, e + 22 + c ≤ tail.size → Pure.endsAt tail e = true →
      e ≤ Pure.lastEndFrom tail c ∧ Pure.lastEndFrom tail c < tail.size) := by
  by_cases h : c + 22 ≤ tail.size
  · rw [lastEndFrom_step tail c h]
    by_cases hf : Pure.endsAt tail (tail.size - 22 - c) = true
    · rw [if_pos hf]
      skip
      refine ⟨by omega, fun _ => hf, fun e he _ => ⟨by omega, by omega⟩⟩
    · rw [if_neg hf]
      have ih := lastEndFrom_spec tail (c + 1)
      refine ⟨ih.1, ih.2.1, fun e he hend => ?_⟩
      by_cases hlast : e + 22 + (c + 1) ≤ tail.size
      · exact ih.2.2 e hlast hend
      · have : e = tail.size - 22 - c := by omega
        subst this
        exact absurd hend hf
  · rw [lastEndFrom_stop tail c (by omega)]
    skip
    refine ⟨Nat.le_refl _, fun hlt => absurd hlt (Nat.lt_irrefl _), fun e he _ => by omega⟩
termination_by tail.size - c

/-- When the search's loop stops, what it found is what the search from no comment finds. -/
theorem lastEnd_exit (tail : Array Byte) (found c : Nat)
    (inv : if found = tail.size then Pure.lastEndFrom tail c = Pure.lastEndFrom tail 0 else found = Pure.lastEndFrom tail 0)
    (done : ¬(decide (found = tail.size) && decide (c + 22 ≤ tail.size)) = true) :
    found = Pure.lastEndFrom tail 0 := by
  by_cases hfound : found = tail.size
  · rw [if_pos hfound] at inv
    have hc : tail.size < c + 22 := by
      simp only [hfound, decide_true, Bool.true_and, decide_eq_true_eq] at done
      omega
    rw [← inv, lastEndFrom_stop tail c hc, hfound]
  · rw [if_neg hfound] at inv
    exact inv

/-- The walk over an extra field's blocks stops at `end` once a block's 4 bytes of id and length no longer fit. -/
theorem zip64BlockFrom_short (d : Array Byte) (x e : Nat) (h : e < x + 4) : Pure.zip64BlockFrom d x e = e := by
  rw [Pure.zip64BlockFrom]
  rw [if_pos (by omega)]

/-- The walk stops at `end` when a block runs past it. -/
theorem zip64BlockFrom_past (d : Array Byte) (x e : Nat) (h : x + 4 ≤ e) (hp : e < x + 4 + Pure.u16 d (x + 2)) :
    Pure.zip64BlockFrom d x e = e := by
  rw [Pure.zip64BlockFrom]
  rw [if_neg (by omega), if_pos (by omega)]

/-- The walk stops at a block whose id is 1. -/
theorem zip64BlockFrom_found (d : Array Byte) (x e : Nat) (h : x + 4 ≤ e) (hp : x + 4 + Pure.u16 d (x + 2) ≤ e)
    (hid : Pure.u16 d x = 1) : Pure.zip64BlockFrom d x e = x := by
  rw [Pure.zip64BlockFrom]
  rw [if_neg (by omega), if_neg (by omega), if_pos hid]

/-- The walk goes past a block whose id isn't 1 and that lies inside the field. -/
theorem zip64BlockFrom_next (d : Array Byte) (x e : Nat) (h : x + 4 ≤ e) (hp : x + 4 + Pure.u16 d (x + 2) ≤ e)
    (hid : ¬Pure.u16 d x = 1) : Pure.zip64BlockFrom d x e = Pure.zip64BlockFrom d (x + 4 + Pure.u16 d (x + 2)) e := by
  conv => lhs; rw [Pure.zip64BlockFrom]
  rw [if_neg (by omega), if_neg (by omega), if_neg hid]

/-- The first header from `at` is the one at `at`. -/
theorem headerAt_zero (d : Array Byte) (at' : Nat) : Pure.headerAt d at' 0 = at' := by
  rw [Pure.headerAt]
  simp

/-- The `k + 1`th header from `at` is the `k`th from where the one at `at` ends. -/
theorem headerAt_next (d : Array Byte) (at' k : Nat) :
    Pure.headerAt d at' (k + 1) = Pure.headerAt d (Pure.headerEnd d at') k := by
  rw [Pure.headerAt]
  simp

/-- The `k + 1`th header after the one at `at` starts where the `k`th one ends. -/
theorem headerAt_succ (d : Array Byte) (k : Nat) : ∀ at' : Nat,
    Pure.headerAt d at' (k + 1) = Pure.headerEnd d (Pure.headerAt d at' k) := by
  induction k with
  | zero =>
    intro at'
    rw [headerAt_next, headerAt_zero, headerAt_zero]
  | succ k ih =>
    intro at'
    rw [headerAt_next, ih (Pure.headerEnd d at'), headerAt_next]

/-- The headers from `at` hold `left + 1` taken headers exactly when the one at `at` is taken and the rest follow it. -/
theorem headersFrom_succ (d : Array Byte) (at' left : Nat) :
    Pure.headersFrom d at' (left + 1) = (Pure.headerOk d at' && Pure.headersFrom d (Pure.headerEnd d at') left) := by
  rw [Pure.headersFrom, if_neg (by omega)]
  simp

/-- No headers left: the directory must end where the last one did. -/
theorem headersFrom_zero (d : Array Byte) (at' : Nat) : Pure.headersFrom d at' 0 = decide (at' = d.size) := by
  rw [Pure.headersFrom, if_pos rfl]

/-- An element of an array with one more pushed onto it: the old one below the old size, the new one at it. -/
theorem push_get (xs : Array Int) (v : Int) (k : Nat) (h : k < xs.size + 1) :
    (xs.push v)[k]! = if k < xs.size then xs[k]! else v := by
  by_cases hk : k < xs.size
  · rw [if_pos hk]
    simp [Array.getElem!_eq_getD, Array.getD, hk, Array.getElem_push_lt, show k < xs.size + 1 by omega]
  · rw [if_neg hk]
    have : k = xs.size := by omega
    subst this
    simp [Array.getElem!_eq_getD, Array.getD]

/-- A loop step of the search that finds an end record: it is the last one. -/
theorem lastEnd_found (tail : Array Byte) (found c : Nat)
    (inv : if found = tail.size then Pure.lastEndFrom tail c = Pure.lastEndFrom tail 0 else found = Pure.lastEndFrom tail 0)
    (hloop : (decide (found = tail.size) && decide (c + 22 ≤ tail.size)) = true)
    (hend : Pure.endsAt tail (tail.size - 22 - c) = true) :
    (if tail.size - 22 - c = tail.size then Pure.lastEndFrom tail (c + 1) = Pure.lastEndFrom tail 0
     else tail.size - 22 - c = Pure.lastEndFrom tail 0) := by
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hloop
  rw [if_neg (by omega)]
  rw [if_pos hloop.1, lastEndFrom_step tail c hloop.2, if_pos hend] at inv
  exact inv

/-- A loop step of the search that finds none: the search goes on with one byte more of comment. -/
theorem lastEnd_next (tail : Array Byte) (found c : Nat)
    (inv : if found = tail.size then Pure.lastEndFrom tail c = Pure.lastEndFrom tail 0 else found = Pure.lastEndFrom tail 0)
    (hloop : (decide (found = tail.size) && decide (c + 22 ≤ tail.size)) = true)
    (hend : ¬Pure.endsAt tail (tail.size - 22 - c) = true) :
    (if found = tail.size then Pure.lastEndFrom tail (c + 1) = Pure.lastEndFrom tail 0
     else found = Pure.lastEndFrom tail 0) := by
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hloop
  rw [if_pos hloop.1] at inv ⊢
  rw [lastEndFrom_step tail c hloop.2, if_neg hend] at inv
  exact inv

/-- When the walk over the blocks stops, what it found is the walk's answer. -/
theorem block_exit (d : Array Byte) (from' e found x : Nat) (walking : Bool)
    (inv : if walking = true then found = e ∧ Pure.zip64BlockFrom d x e = Pure.zip64BlockFrom d from' e
      else found = Pure.zip64BlockFrom d from' e)
    (done : ¬(walking && decide (x + 4 ≤ e)) = true) : found = Pure.zip64BlockFrom d from' e := by
  cases walking
  · simpa using inv
  · simp only [ite_true] at inv
    simp only [Bool.true_and, decide_eq_true_eq] at done
    rw [inv.1, ← inv.2, zip64BlockFrom_short d x e (by omega)]

/-- A header is taken when its checks hold with the ZIP64 block its extra field's walk finds. -/
theorem headerOk_of_block (d : Array Byte) (at' : Nat) :
    Pure.headerOk d at' = Pure.headerOkWith d at' (Pure.zip64BlockFrom d (Pure.extraStart d at') (Pure.extraEnd d at')) := by
  rfl

/-- A header taken: the headers still to read start where it ends. -/
theorem walk_taken (d : Array Byte) (count at' n : Nat)
    (inv : Pure.headersFrom d 0 count = Pure.headersFrom d at' (count - n)) (hn : n < count)
    (hok : Pure.headerOk d at' = true) :
    Pure.headersFrom d 0 count = Pure.headersFrom d (Pure.headerEnd d at') (count - (n + 1)) := by
  rw [inv, show count - n = (count - (n + 1)) + 1 by omega, headersFrom_succ, hok]
  simp

/-- A header refused: the directory isn't one this reader takes. -/
theorem walk_refused (d : Array Byte) (count at' n : Nat)
    (inv : Pure.headersFrom d 0 count = Pure.headersFrom d at' (count - n)) (hn : n < count)
    (hok : ¬Pure.headerOk d at' = true) : ¬Pure.headersFrom d 0 count = true := by
  rw [inv, show count - n = (count - (n + 1)) + 1 by omega, headersFrom_succ]
  simp_all

/-- When the walk over the headers stops refused, or short of the directory's end, the directory isn't taken. -/
theorem central_refused (d : Array Byte) (count at' n : Nat) (ok : Bool) (h1 : n ≤ count)
    (inv : if ok = true then Pure.headersFrom d 0 count = Pure.headersFrom d at' (count - n)
      else ¬Pure.headersFrom d 0 count = true)
    (done : ¬(ok && decide (n < count)) = true) (cond : (!ok || decide ¬at' = d.size) = true) :
    ¬Pure.headersFrom d 0 count = true := by
  cases ok
  · simpa using inv
  · simp only [ite_true] at inv
    simp only [Bool.true_and, decide_eq_true_eq] at done
    simp only [Bool.not_true, Bool.false_or, decide_eq_true_eq] at cond
    rw [inv, show count - n = 0 by omega, headersFrom_zero]
    simpa using cond

/-- When the walk over the headers takes them all and ends at the directory's end, the directory is taken. -/
theorem central_accepted (d : Array Byte) (count at' n : Nat) (ok : Bool) (h1 : n ≤ count)
    (inv : if ok = true then Pure.headersFrom d 0 count = Pure.headersFrom d at' (count - n)
      else ¬Pure.headersFrom d 0 count = true)
    (done : ¬(ok && decide (n < count)) = true) (cond : ¬(!ok || decide ¬at' = d.size) = true) :
    Pure.headersFrom d 0 count = true := by
  cases ok
  · simp at cond
  · simp only [ite_true] at inv
    simp only [Bool.true_and, decide_eq_true_eq] at done
    simp only [Bool.not_true, Bool.false_or, decide_eq_true_eq, Decidable.not_not] at cond
    rw [inv, show count - n = 0 by omega, headersFrom_zero]
    simpa using cond

/-- What an entry that fits says, clause by clause. -/
theorem fits_parts (locals compressed : Array Int) (headers : Array Byte) (k dir : Nat)
    (h : Pure.entryFits locals compressed headers k dir = true) :
    k < locals.size ∧ k < compressed.size ∧ Pure.localHeaderAt headers k = true ∧ 0 ≤ compressed[k]! ∧
      Pure.endBefore locals compressed headers k ≤ locals[k]! ∧ Pure.spanEndOf locals compressed headers k ≤ dir := by
  unfold Pure.entryFits at h
  simpa using h

/-- An entry that fits starts its data after its offset, and ends it no earlier. -/
theorem fits_span (locals compressed : Array Int) (headers : Array Byte) (k dir : Nat)
    (h : Pure.entryFits locals compressed headers k dir = true) :
    locals[k]! ≤ Pure.dataStartOf locals headers k ∧
      Pure.dataStartOf locals headers k ≤ Pure.spanEndOf locals compressed headers k := by
  obtain ⟨hl, hc, _, hz, _, _⟩ := fits_parts locals compressed headers k dir h
  unfold Pure.spanEndOf Pure.dataStartOf
  simp only [hl, hc, if_true]
  omega

/-- Entries that each fit start at 0 or later, and each ends no later than any later one starts. -/
theorem fits_ordered (locals compressed : Array Int) (headers : Array Byte) (dir n : Nat)
    (h : ∀ j < n, Pure.entryFits locals compressed headers j dir = true) :
    ∀ j, j < n → 0 ≤ locals[j]! ∧ ∀ i, i < j → Pure.spanEndOf locals compressed headers i ≤ locals[j]! := by
  intro j
  induction j with
  | zero =>
    intro hn
    have hf := fits_parts locals compressed headers 0 dir (h 0 hn)
    simp only [Pure.endBefore, Nat.lt_irrefl, if_false] at hf
    exact ⟨hf.2.2.2.2.1, fun i hi => absurd hi (Nat.not_lt_zero i)⟩
  | succ j ih =>
    intro hn
    have hf := fits_parts locals compressed headers (j + 1) dir (h (j + 1) hn)
    simp only [Pure.endBefore, Nat.succ_pos, if_true, Nat.add_sub_cancel] at hf
    have hprev := ih (by omega)
    have hspan := fits_span locals compressed headers j dir (h j (by omega))
    refine ⟨by omega, fun i hi => ?_⟩
    by_cases hij : i = j
    · subst hij
      exact hf.2.2.2.2.1
    · have := hprev.2 i (by omega)
      omega

end ZipReadRules
