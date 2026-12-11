import «ascii-rules.types»

/-! Facts about the rules the contracts of `ascii-rules.ts` are stated with: each rule's equations, one case at a
time, and how reading on from a point after skipping some is reading on from further on. -/

namespace AsciiRules

/-- A one-element slice's first element is the element at its start, past the end as well. -/
@[simp, grind =] theorem extract_get0 {α : Type} [Inhabited α] (a : Array α) (i : Nat) : (a.extract i (i + 1))[0]! = a[i]! := by
  by_cases h : i < a.size
  · rw [getElem!_pos (a.extract i (i + 1)) 0 (by simp; omega), getElem!_pos a i h]
    simp
  · rw [getElem!_neg a i h, getElem!_neg (a.extract i (i + 1)) 0 (by simp; omega)]

theorem partEnd_ge (text : Array String) (masked : Array Bool) (part : Array String) (j : Nat) (h : text.size ≤ j) :
    Pure.partEnd text masked part j = text.size := by
  rw [Pure.partEnd, ite_eq_left h]

theorem partEnd_stop (text : Array String) (masked : Array Bool) (part : Array String) (j : Nat) (h : j < text.size)
    (hc : ¬Pure.continuesAt text masked part j = true) : Pure.partEnd text masked part j = j := by
  rw [Pure.partEnd, ite_eq_right (by omega), ite_eq_left hc]

theorem partEnd_step (text : Array String) (masked : Array Bool) (part : Array String) (j : Nat) (h : j < text.size)
    (hc : Pure.continuesAt text masked part j = true) :
    Pure.partEnd text masked part j = Pure.partEnd text masked part (j + 1) := by
  rw [Pure.partEnd, ite_eq_right (by omega), ite_eq_right (by simpa using hc)]

theorem partEnd_bounds (text : Array String) (masked : Array Bool) (part : Array String) (j : Nat) :
    min j text.size ≤ Pure.partEnd text masked part j ∧ Pure.partEnd text masked part j ≤ text.size := by
  by_cases h : text.size ≤ j
  · rw [partEnd_ge text masked part j h]; unfold Offset; omega
  · by_cases hc : Pure.continuesAt text masked part j = true
    · rw [partEnd_step text masked part j (by omega) hc]
      have := partEnd_bounds text masked part (j + 1)
      unfold Offset at *; omega
    · rw [partEnd_stop text masked part j (by omega) hc]; unfold Offset; omega
termination_by text.size - j

/-- Asking a set of the start code points whether the code point at `i` starts an identifier is asking the table. -/
theorem startsAt_set (text : Array String) (masked : Array Bool) (chars : Array String) (set : Std.HashSet String) (i : Nat)
    (hs : ∀ x, set.contains x = chars.contains x) (hi : i < text.size) :
    (decide (i < masked.size) && !masked[i]! && set.contains text[i]!) = Pure.startsAt text masked chars i := by
  unfold Pure.startsAt; rw [hs]; simp [hi, Bool.and_assoc]

/-- Asking a set of the part code points whether the code point at `i` continues an identifier is asking the table. -/
theorem continuesAt_set (text : Array String) (masked : Array Bool) (chars : Array String) (set : Std.HashSet String) (i : Nat)
    (hs : ∀ x, set.contains x = chars.contains x) (hi : i < text.size) :
    (decide (i < masked.size) && !masked[i]! && set.contains text[i]!) = Pure.continuesAt text masked chars i := by
  unfold Pure.continuesAt; rw [hs]; simp [hi, Bool.and_assoc]

theorem samePointsFrom_size (a b : Array String) (j : Nat) (h : a.size ≠ b.size) : Pure.samePointsFrom a b j = false := by
  rw [Pure.samePointsFrom, ite_eq_left h]

theorem samePointsFrom_end (a b : Array String) (j : Nat) (h : a.size = b.size) (hj : a.size ≤ j) :
    Pure.samePointsFrom a b j = true := by
  rw [Pure.samePointsFrom, ite_eq_right (by omega), ite_eq_left hj]

theorem samePointsFrom_step (a b : Array String) (j : Nat) (h : a.size = b.size) (hj : j < a.size) :
    Pure.samePointsFrom a b j = (decide (a[j]! = b[j]!) && Pure.samePointsFrom a b (j + 1)) := by
  rw [Pure.samePointsFrom, ite_eq_right (by omega), ite_eq_right (by omega)]
  simp

theorem entryFrom_ge (names : Array (Array String)) (name : Array String) (k : Nat) (h : names.size ≤ k) :
    Pure.entryFrom names name k = names.size := by
  rw [Pure.entryFrom, ite_eq_left h]

theorem entryFrom_hit (names : Array (Array String)) (name : Array String) (k : Nat) (h : k < names.size)
    (hs : Pure.samePointsFrom names[k]! name 0 = true) : Pure.entryFrom names name k = k := by
  rw [Pure.entryFrom, ite_eq_right (by omega), ite_eq_left hs]

theorem entryFrom_step (names : Array (Array String)) (name : Array String) (k : Nat) (h : k < names.size)
    (hs : ¬Pure.samePointsFrom names[k]! name 0 = true) : Pure.entryFrom names name k = Pure.entryFrom names name (k + 1) := by
  rw [Pure.entryFrom, ite_eq_right (by omega), ite_eq_right hs]

theorem occursFrom_end (text word : Array String) (p j : Nat) (hj : word.size ≤ j) : Pure.occursFrom text word p j = true := by
  rw [Pure.occursFrom, ite_eq_left hj]

theorem occursFrom_step (text word : Array String) (p j : Nat) (hj : j < word.size) :
    Pure.occursFrom text word p j = (decide (p + j < text.size) && decide (text[p + j]! = word[j]!) && Pure.occursFrom text word p (j + 1)) := by
  rw [Pure.occursFrom, ite_eq_right (by omega)]
  simp [Bool.and_assoc]

theorem replacedFrom_end (text part word name : Array String) (p s : Nat) (h : text.size ≤ p) :
    Pure.replacedFrom text part word name p s = #[] := by
  rw [Pure.replacedFrom, ite_eq_left h]

theorem replacedFrom_skip (text part word name : Array String) (p s : Nat) (h : p < text.size) (hs : 0 < s) :
    Pure.replacedFrom text part word name p s = Pure.replacedFrom text part word name (p + 1) (s - 1) := by
  rw [Pure.replacedFrom, ite_eq_right (by omega), ite_eq_left hs]

/-- The skip a rule passes on, guarded so it is never below 0 in JavaScript either, is the natural-number difference. -/
theorem skip_guarded (a b : Nat) : (if a > b then a - b - 1 else 0) = a - b - 1 := by
  split <;> omega

theorem replacedFrom_whole (text part word name : Array String) (p : Nat) (h : p < text.size)
    (hw : Pure.wholeAt text part word p = true) :
    Pure.replacedFrom text part word name p 0 = name ++ Pure.replacedFrom text part word name (p + 1) (word.size - 1) := by
  rw [Pure.replacedFrom, ite_eq_right (by omega), ite_eq_right (by omega), ite_eq_left hw]
  have : (if word.size > 0 then word.size - 1 else 0) = word.size - 1 := by split <;> omega
  rw [this]

theorem replacedFrom_plain (text part word name : Array String) (p : Nat) (h : p < text.size)
    (hw : ¬Pure.wholeAt text part word p = true) :
    Pure.replacedFrom text part word name p 0 = #[text[p]!] ++ Pure.replacedFrom text part word name (p + 1) 0 := by
  rw [Pure.replacedFrom, ite_eq_right (by omega), ite_eq_right (by omega), ite_eq_right hw]

/-- Skipping `s` code points from `p` is reading on from `p + s`. -/
theorem replacedFrom_shift (text part word name : Array String) (p s : Nat) :
    Pure.replacedFrom text part word name p s = Pure.replacedFrom text part word name (p + s) 0 := by
  induction s generalizing p with
  | zero => rfl
  | succ s ih =>
    by_cases h : text.size ≤ p
    · rw [replacedFrom_end _ _ _ _ _ _ h, replacedFrom_end _ _ _ _ _ _ (by omega)]
    · rw [replacedFrom_skip _ _ _ _ _ _ (by omega) (by omega), Nat.add_sub_cancel, ih (p + 1)]
      congr 1; omega

theorem readBackFrom_end (text part : Array String) (names standIns : Array (Array String)) (k : Nat)
    (h : standIns.size ≤ k ∨ names.size ≤ k) : Pure.readBackFrom text part names standIns k = text := by
  rw [Pure.readBackFrom, ite_eq_left (by omega)]

theorem readBackFrom_step (text part : Array String) (names standIns : Array (Array String)) (k : Nat)
    (h1 : k < standIns.size) (h2 : k < names.size) :
    Pure.readBackFrom text part names standIns k =
      Pure.readBackFrom (Pure.replacedFrom text part standIns[k]! names[k]! 0 0) part names standIns (k + 1) := by
  rw [Pure.readBackFrom, ite_eq_right (by omega)]

theorem standInFrom_end (text : Array String) (masked : Array Bool) (st part : Array String)
    (names standIns : Array (Array String)) (i s : Nat) (h : text.size ≤ i) :
    Pure.standInFrom text masked st part names standIns i s = #[] := by
  rw [Pure.standInFrom, ite_eq_left h]

theorem standInFrom_skip (text : Array String) (masked : Array Bool) (st part : Array String)
    (names standIns : Array (Array String)) (i s : Nat) (h : i < text.size) (hs : 0 < s) :
    Pure.standInFrom text masked st part names standIns i s = Pure.standInFrom text masked st part names standIns (i + 1) (s - 1) := by
  rw [Pure.standInFrom, ite_eq_right (by omega), ite_eq_left hs]

theorem standInFrom_plain (text : Array String) (masked : Array Bool) (st part : Array String)
    (names standIns : Array (Array String)) (i : Nat) (h : i < text.size) (hs : ¬Pure.startsAt text masked st i = true) :
    Pure.standInFrom text masked st part names standIns i 0 = #[text[i]!] ++ Pure.standInFrom text masked st part names standIns (i + 1) 0 := by
  rw [Pure.standInFrom, ite_eq_right (by omega), ite_eq_right (by omega), ite_eq_left hs]

theorem standInFrom_start (text : Array String) (masked : Array Bool) (st part : Array String)
    (names standIns : Array (Array String)) (i : Nat) (h : i < text.size) (hs : Pure.startsAt text masked st i = true) :
    Pure.standInFrom text masked st part names standIns i 0 =
      (if Pure.entryFrom names (text.extract i (Pure.partEnd text masked part (i + 1))) 0 < names.size ∧
          Pure.entryFrom names (text.extract i (Pure.partEnd text masked part (i + 1))) 0 < standIns.size
        then standIns[Pure.entryFrom names (text.extract i (Pure.partEnd text masked part (i + 1))) 0]!
        else text.extract i (Pure.partEnd text masked part (i + 1))) ++
      Pure.standInFrom text masked st part names standIns (i + 1) (Pure.partEnd text masked part (i + 1) - i - 1) := by
  rw [Pure.standInFrom, ite_eq_right (by omega), ite_eq_right (by omega), ite_eq_right (by simpa using hs)]
  simp only [extract_get0, skip_guarded]

theorem standInFrom_shift (text : Array String) (masked : Array Bool) (st part : Array String)
    (names standIns : Array (Array String)) (i s : Nat) :
    Pure.standInFrom text masked st part names standIns i s = Pure.standInFrom text masked st part names standIns (i + s) 0 := by
  induction s generalizing i with
  | zero => rfl
  | succ s ih =>
    by_cases h : text.size ≤ i
    · rw [standInFrom_end _ _ _ _ _ _ _ _ h, standInFrom_end _ _ _ _ _ _ _ _ (by omega)]
    · rw [standInFrom_skip _ _ _ _ _ _ _ _ (by omega) (by omega), Nat.add_sub_cancel, ih (i + 1)]
      congr 1; omega

/-- A word that occurs from its `j`-th code point on ends inside the text. -/
theorem occursFrom_le (text word : Array String) (p j : Nat) (h : Pure.occursFrom text word p j = true) (hj : j < word.size) :
    p + word.size ≤ text.size := by
  rw [occursFrom_step text word p j hj] at h
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  by_cases hl : j + 1 < word.size
  · exact occursFrom_le text word p (j + 1) h.2 hl
  · omega
termination_by word.size - j

theorem push_append' {α : Type} (a : Array α) (x : α) (l : Array α) : a.push x ++ l = a ++ (#[x] ++ l) := by
  rw [Array.push_eq_append, Array.append_assoc]

theorem extract_first {α : Type} [Inhabited α] (a : Array α) (j : Nat) (h : j < a.size) :
    a.extract j a.size = #[a[j]!] ++ a.extract (j + 1) a.size := by
  apply Array.toList_inj.mp
  rw [getElem!_pos a j h]
  simp only [Array.toList_extract, Array.toList_append, List.extract_eq_take_drop]
  rw [List.drop_eq_getElem_cons (by simpa using h)]
  have : a.size - j = (a.size - (j + 1)) + 1 := by omega
  rw [this, List.take_succ_cons, ← List.drop_drop]
  simp

theorem extract_all {α : Type} (a : Array α) : a.extract 0 a.size = a := by simp
theorem extract_none {α : Type} (a : Array α) (j : Nat) (h : a.size ≤ j) : a.extract j a.size = #[] := by
  simp; omega


/-- Whether the next code point of `l`, if any, is one no identifier continues with. -/
def nextOk (pc : Array String) (l : List String) : Bool :=
  match l.head? with
  | none => true
  | some d => !pc.contains d

/-- `replacedFrom` read over a list: `prev` says the code point before the list continues identifiers. -/
def repL (pc W Nm : Array String) : Bool → List String → Nat → List String
  | _, [], _ => []
  | _, c :: rest, s + 1 => repL pc W Nm (pc.contains c) rest s
  | prev, c :: rest, 0 =>
    if 0 < W.size ∧ prev = false ∧ (c :: rest).take W.size = W.toList ∧ nextOk pc ((c :: rest).drop W.size) = true
    then Nm.toList ++ repL pc W Nm (pc.contains c) rest (W.size - 1)
    else c :: repL pc W Nm (pc.contains c) rest 0

theorem getElem!_toList (T : Array String) (i : Nat) : T.toList[i]! = T[i]! := by
  by_cases h : i < T.size
  · rw [getElem!_pos T i h, getElem!_pos T.toList i (by simpa using h)]; simp
  · rw [getElem!_neg T i h, getElem!_neg T.toList i (by simpa using h)]

theorem drop_cons (T : Array String) (p : Nat) (h : p < T.size) : T.toList.drop p = T[p]! :: T.toList.drop (p + 1) := by
  rw [List.drop_eq_getElem_cons (by simpa using h), getElem!_pos T p h]; simp

theorem occursFrom_iff (T W : Array String) (p j : Nat) :
    Pure.occursFrom T W p j = true ↔ ∀ t, j ≤ t → t < W.size → p + t < T.size ∧ T[p + t]! = W[t]! := by
  by_cases hj : W.size ≤ j
  · rw [occursFrom_end T W p j hj]; simp; intro t h1 h2; omega
  · rw [occursFrom_step T W p j (by omega)]
    simp only [Bool.and_eq_true, decide_eq_true_eq]
    rw [occursFrom_iff T W p (j + 1)]
    constructor
    · rintro ⟨⟨h1, h2⟩, h3⟩ t ht1 ht2
      by_cases e : t = j
      · subst e; exact ⟨h1, h2⟩
      · exact h3 t (by omega) ht2
    · intro h
      exact ⟨h j (le_refl _) (by omega), fun t ht1 ht2 => h t (by omega) ht2⟩
termination_by W.size - j

theorem take_iff (T W : Array String) (p : Nat) :
    (T.toList.drop p).take W.size = W.toList ↔ ∀ t, t < W.size → p + t < T.size ∧ T[p + t]! = W[t]! := by
  constructor
  · intro h t ht
    have hl := congrArg List.length h
    simp only [List.length_take, List.length_drop, Array.length_toList] at hl
    have hpt : p + t < T.size := by omega
    refine ⟨hpt, ?_⟩
    have := congrArg (fun l => l[t]!) h
    rw [← getElem!_toList, ← getElem!_toList W, ← this]
    rw [getElem!_pos _ t (by simp; omega), getElem!_pos T.toList (p + t) (by simpa using hpt)]
    simp
  · intro h
    apply List.ext_getElem
    · simp only [List.length_take, List.length_drop, Array.length_toList]
      by_cases hw : W.size = 0
      · omega
      · have := (h (W.size - 1) (by omega)).1; omega
    · intro t h1 h2
      simp only [List.getElem_take, List.getElem_drop, Array.getElem_toList]
      obtain ⟨hb, he⟩ := h t (by simpa using h2)
      rw [getElem!_pos T (p + t) hb, getElem!_pos W t (by simpa using h2)] at he
      exact he

theorem nextOk_drop (pc T : Array String) (q : Nat) :
    nextOk pc (T.toList.drop q) = true ↔ (T.size ≤ q ∨ ¬pc.contains T[q]! = true) := by
  by_cases h : q < T.size
  · rw [drop_cons T q h]; simp [nextOk]; omega
  · rw [List.drop_eq_nil_of_le (by simp; omega)]; simp [nextOk]; omega

theorem occurs_take (T W : Array String) (p : Nat) :
    Pure.occursFrom T W p 0 = true ↔ (T.toList.drop p).take W.size = W.toList := by
  rw [occursFrom_iff, take_iff]; simp

theorem whole_iff (T pc W : Array String) (p : Nat) :
    Pure.wholeAt T pc W p = true ↔ (0 < W.size ∧ (decide (p ≠ 0) && pc.contains T[p - 1]!) = false ∧
      (T.toList.drop p).take W.size = W.toList ∧ nextOk pc ((T.toList.drop p).drop W.size) = true) := by
  unfold Pure.wholeAt
  rw [List.drop_drop, nextOk_drop, ← occurs_take]
  simp only [extract_get0, decide_eq_true_eq, ge_iff_le, Bool.and_eq_false_iff, decide_eq_false_iff_not, Decidable.not_not]
  constructor
  · rintro ⟨h1, _, h2, h3, h4⟩
    refine ⟨h1, ?_, h2, ?_⟩
    · rcases h3 with h | h
      · left; exact h
      · right; simpa using h
    · rcases h4 with h | h
      · left; omega
      · right; exact h
  · rintro ⟨h1, h3, h2, h4⟩
    refine ⟨h1, occursFrom_le T W p 0 h2 h1, h2, ?_, ?_⟩
    · rcases h3 with h | h
      · left; exact h
      · right; simpa using h
    · rcases h4 with h | h
      · left; omega
      · right; exact h

/-- `replacedFrom` is `repL` over the rest of the text, with whether the code point before continues identifiers. -/
theorem replacedFrom_repL (T pc W Nm : Array String) (p s : Nat) (_hp : p ≤ T.size) :
    (Pure.replacedFrom T pc W Nm p s).toList = repL pc W Nm (decide (p ≠ 0) && pc.contains T[p - 1]!) (T.toList.drop p) s := by
  by_cases h : T.size ≤ p
  · rw [replacedFrom_end _ _ _ _ _ _ h, List.drop_eq_nil_of_le (by simp; omega)]
    cases s <;> simp [repL]
  · have hc := drop_cons T p (by omega)
    cases s with
    | succ s =>
      rw [replacedFrom_skip _ _ _ _ _ _ (by omega) (by omega), hc, Nat.add_sub_cancel,
        replacedFrom_repL T pc W Nm (p + 1) s (by omega)]
      simp [repL]
    | zero =>
      by_cases hw : Pure.wholeAt T pc W p = true
      · have hw' := (whole_iff T pc W p).mp hw
        rw [replacedFrom_whole _ _ _ _ _ (by omega) hw, Array.toList_append,
          replacedFrom_repL T pc W Nm (p + 1) (W.size - 1) (by omega), hc]
        rw [hc] at hw'
        simp only [repL]
        rw [ite_eq_left hw']
        simp
      · have hw' : ¬_ := fun e => hw ((whole_iff T pc W p).mpr e)
        rw [replacedFrom_plain _ _ _ _ _ (by omega) hw, Array.toList_append,
          replacedFrom_repL T pc W Nm (p + 1) 0 (by omega), hc]
        rw [hc] at hw'
        simp only [repL]
        rw [ite_eq_right hw']
        simp
termination_by T.size - p

/-- One piece of what the stand-in rule writes: a code point it keeps, or an identifier it replaces, by its entry. -/
inductive Chunk where
  | point (c : String)
  | ident (k : Nat)

/-- What a piece reads as once the entries below `K` are read back. -/
def piece (N S : Array (Array String)) (K : Nat) : Chunk → List String
  | .point c => [c]
  | .ident k => if k < K then (N[k]!).toList else (S[k]!).toList

def flat (N S : Array (Array String)) (K : Nat) (C : List Chunk) : List String := C.flatMap (piece N S K)

/-- The pieces the stand-in rule reads from `i` on, the first `s` code points being the rest of an identifier. -/
def chunksFrom (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (i s : Nat) : List Chunk :=
  if T.size ≤ i then [] else
  if 0 < s then chunksFrom T masked st pc N S (i + 1) (s - 1) else
  if ¬Pure.startsAt T masked st i = true then .point T[i]! :: chunksFrom T masked st pc N S (i + 1) 0 else
  if Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < N.size ∧
      Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < S.size
  then .ident (Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0) ::
    chunksFrom T masked st pc N S (i + 1) (Pure.partEnd T masked pc (i + 1) - i - 1)
  else (T.extract i (Pure.partEnd T masked pc (i + 1))).toList.map .point ++
    chunksFrom T masked st pc N S (i + 1) (Pure.partEnd T masked pc (i + 1) - i - 1)
termination_by T.size - i

theorem flat_cons (N S : Array (Array String)) (K : Nat) (x : Chunk) (C : List Chunk) :
    flat N S K (x :: C) = piece N S K x ++ flat N S K C := by simp [flat]

theorem flat_append (N S : Array (Array String)) (K : Nat) (C D : List Chunk) :
    flat N S K (C ++ D) = flat N S K C ++ flat N S K D := by simp [flat]

theorem flat_points (N S : Array (Array String)) (K : Nat) (l : List String) :
    flat N S K (l.map .point) = l := by
  induction l with
  | nil => rfl
  | cons c l ih => rw [List.map_cons, flat_cons, ih]; rfl

/-- What the stand-in rule writes is its pieces with no entry read back. -/
theorem standInFrom_chunks (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (i s : Nat) :
    (Pure.standInFrom T masked st pc N S i s).toList = flat N S 0 (chunksFrom T masked st pc N S i s) := by
  rw [chunksFrom]
  by_cases h : T.size ≤ i
  · rw [standInFrom_end _ _ _ _ _ _ _ _ h, ite_eq_left h]; rfl
  · rw [ite_eq_right h]
    by_cases hs : 0 < s
    · rw [standInFrom_skip _ _ _ _ _ _ _ _ (by omega) hs, ite_eq_left hs, standInFrom_chunks T masked st pc N S (i + 1) (s - 1)]
    · rw [ite_eq_right hs, show s = 0 by omega]
      by_cases ha : Pure.startsAt T masked st i = true
      · rw [ite_eq_right (show ¬(¬Pure.startsAt T masked st i = true) by simpa using ha),
          standInFrom_start _ _ _ _ _ _ _ (by omega) ha, Array.toList_append, standInFrom_chunks T masked st pc N S (i + 1)]
        by_cases hk : Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < N.size ∧
            Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < S.size
        · rw [ite_eq_left hk, ite_eq_left hk, flat_cons]; simp [piece]
        · rw [ite_eq_right hk, ite_eq_right hk, flat_append, flat_points]
      · rw [standInFrom_plain _ _ _ _ _ _ _ (by omega) ha, ite_eq_left ha, Array.toList_append,
          standInFrom_chunks T masked st pc N S (i + 1) 0, flat_cons]
        rfl
termination_by T.size - i

theorem chunksFrom_end (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (i s : Nat)
    (h : T.size ≤ i) : chunksFrom T masked st pc N S i s = [] := by
  rw [chunksFrom, ite_eq_left h]

theorem chunksFrom_shift (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (i s : Nat) :
    chunksFrom T masked st pc N S i s = chunksFrom T masked st pc N S (i + s) 0 := by
  induction s generalizing i with
  | zero => rfl
  | succ s ih =>
    by_cases h : T.size ≤ i
    · rw [chunksFrom_end _ _ _ _ _ _ _ _ h, chunksFrom_end _ _ _ _ _ _ _ _ (by omega)]
    · rw [chunksFrom, ite_eq_right h, ite_eq_left (by omega), Nat.add_sub_cancel, ih (i + 1)]
      congr 1; omega

theorem samePointsFrom_eq (a b : Array String) (j : Nat) (h : Pure.samePointsFrom a b j = true) :
    a.size = b.size ∧ ∀ t, j ≤ t → t < a.size → a[t]! = b[t]! := by
  by_cases hs : a.size = b.size
  · refine ⟨hs, ?_⟩
    by_cases hj : a.size ≤ j
    · intro t h1 h2; omega
    · rw [samePointsFrom_step a b j hs (by omega)] at h
      simp only [Bool.and_eq_true, decide_eq_true_eq] at h
      have ih := (samePointsFrom_eq a b (j + 1) h.2).2
      intro t h1 h2
      by_cases e : t = j
      · subst e; exact h.1
      · exact ih t (by omega) h2
  · rw [samePointsFrom_size a b j hs] at h; simp at h
termination_by a.size - j

theorem samePointsFrom_same (a b : Array String) (h : Pure.samePointsFrom a b 0 = true) : a = b := by
  obtain ⟨hs, he⟩ := samePointsFrom_eq a b 0 h
  apply Array.ext hs
  intro t h1 h2
  have := he t (by omega) h1
  rw [getElem!_pos a t h1, getElem!_pos b t h2] at this
  exact this

theorem entryFrom_found (N : Array (Array String)) (name : Array String) (j : Nat) (h : Pure.entryFrom N name j < N.size) :
    Pure.samePointsFrom N[Pure.entryFrom N name j]! name 0 = true := by
  by_cases hj : N.size ≤ j
  · rw [entryFrom_ge N name j hj] at h; exact absurd h (Nat.lt_irrefl _)
  · by_cases hs : Pure.samePointsFrom N[j]! name 0 = true
    · rw [entryFrom_hit N name j (by omega) hs]; exact hs
    · rw [entryFrom_step N name j (by omega) hs] at h ⊢
      exact entryFrom_found N name (j + 1) h
termination_by N.size - j

theorem entryFrom_le (N : Array (Array String)) (name : Array String) (j : Nat) : Pure.entryFrom N name j ≤ N.size := by
  by_cases hj : N.size ≤ j
  · rw [entryFrom_ge N name j hj]
  · by_cases hs : Pure.samePointsFrom N[j]! name 0 = true
    · rw [entryFrom_hit N name j (by omega) hs]; unfold Offset; omega
    · rw [entryFrom_step N name j (by omega) hs]; exact entryFrom_le N name (j + 1)
termination_by N.size - j

theorem entryFrom_le_hit (N : Array (Array String)) (name : Array String) (j k : Nat) (hj : j ≤ k) (hk : k < N.size)
    (hs : Pure.samePointsFrom N[k]! name 0 = true) : Pure.entryFrom N name j ≤ k := by
  by_cases hjs : Pure.samePointsFrom N[j]! name 0 = true
  · rw [entryFrom_hit N name j (by omega) hjs]; unfold Offset; omega
  · have hne : j ≠ k := by rintro rfl; exact hjs hs
    rw [entryFrom_step N name j (by omega) hjs]; exact entryFrom_le_hit N name (j + 1) k (by omega) hk hs
termination_by k - j

/-- When `index` maps each name's text to its place in `N`, the first entry that is `name`, if any, is where `index`
maps the text of `name`. -/
theorem entryFrom_index (index : Std.HashMap String Int) (N : Array (Array String)) (name : Array String)
    (hreq : ∀ m < N.size, index.contains (String.intercalate "" N[m]!.toList) = true ∧ index.get! (String.intercalate "" N[m]!.toList) = m)
    (hr : Pure.entryFrom N name 0 < N.size) :
    index.contains (String.intercalate "" name.toList) = true ∧ index.get! (String.intercalate "" name.toList) = Pure.entryFrom N name 0 := by
  have h := hreq _ hr
  rw [samePointsFrom_same _ _ (entryFrom_found N name 0 hr)] at h
  exact h

theorem extract_drop (T : Array String) (i e : Nat) (h1 : i ≤ e) (_h2 : e ≤ T.size) :
    (T.extract i e).toList ++ T.toList.drop e = T.toList.drop i := by
  rw [Array.toList_extract, List.extract_eq_take_drop]
  have : T.toList.drop e = (T.toList.drop i).drop (e - i) := by rw [List.drop_drop]; congr 1; omega
  rw [this, List.take_append_drop]

/-- With every entry read back, the pieces are the text again. -/
theorem chunks_all (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (K i : Nat)
    (hK : N.size ≤ K) : flat N S K (chunksFrom T masked st pc N S i 0) = T.toList.drop i := by
  rw [chunksFrom]
  by_cases h : T.size ≤ i
  · rw [ite_eq_left h, List.drop_eq_nil_of_le (by simp; omega)]; rfl
  · rw [ite_eq_right h, ite_eq_right (by omega)]
    have hb := partEnd_bounds T masked pc (i + 1)
    have hlo : i + 1 ≤ (Pure.partEnd T masked pc (i + 1) : Nat) := le_trans (Nat.le_min.mpr ⟨le_refl _, by omega⟩) hb.1
    have hhi : (Pure.partEnd T masked pc (i + 1) : Nat) ≤ T.size := hb.2
    have he : Pure.partEnd T masked pc (i + 1) - i - 1 + (i + 1) = Pure.partEnd T masked pc (i + 1) := by
      unfold Offset at *; omega
    by_cases ha : Pure.startsAt T masked st i = true
    · rw [ite_eq_right (show ¬(¬Pure.startsAt T masked st i = true) by simpa using ha)]
      by_cases hk : Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < N.size ∧
          Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < S.size
      · rw [ite_eq_left hk, flat_cons, chunksFrom_shift, Nat.add_comm (i + 1), he,
          chunks_all T masked st pc N S K (Pure.partEnd T masked pc (i + 1)) hK]
        have hk1 : (Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 : Nat) < N.size := hk.1
        simp only [piece, ite_eq_left (show Pure.entryFrom N (T.extract i (Pure.partEnd T masked pc (i + 1))) 0 < K by
          unfold Offset at *; omega)]
        rw [samePointsFrom_same _ _ (entryFrom_found N _ 0 hk.1)]
        exact extract_drop T i _ (by unfold Offset at *; omega) hhi
      · rw [ite_eq_right hk, flat_append, flat_points, chunksFrom_shift, Nat.add_comm (i + 1), he,
          chunks_all T masked st pc N S K (Pure.partEnd T masked pc (i + 1)) hK]
        exact extract_drop T i _ (by unfold Offset at *; omega) hhi
    · rw [ite_eq_left ha, flat_cons, chunks_all T masked st pc N S K (i + 1) hK, drop_cons T i (by omega)]
      rfl
termination_by T.size - i
decreasing_by all_goals (unfold Offset at *; omega)

theorem repL_plain (pc W Nm : Array String) (prev : Bool) (c : String) (rest : List String)
    (h : ¬(0 < W.size ∧ prev = false ∧ (c :: rest).take W.size = W.toList ∧ nextOk pc ((c :: rest).drop W.size) = true)) :
    repL pc W Nm prev (c :: rest) 0 = c :: repL pc W Nm (pc.contains c) rest 0 := by
  simp only [repL]; rw [ite_eq_right h]

theorem repL_whole (pc W Nm : Array String) (prev : Bool) (c : String) (rest : List String)
    (h : 0 < W.size ∧ prev = false ∧ (c :: rest).take W.size = W.toList ∧ nextOk pc ((c :: rest).drop W.size) = true) :
    repL pc W Nm prev (c :: rest) 0 = Nm.toList ++ repL pc W Nm (pc.contains c) rest (W.size - 1) := by
  simp only [repL]; rw [ite_eq_left h]

/-- A run of identifier code points after one never starts a whole word. -/
theorem repL_partrun (pc W Nm : Array String) (Y rest : List String) (hY : ∀ c ∈ Y, pc.contains c = true) :
    repL pc W Nm true (Y ++ rest) 0 = Y ++ repL pc W Nm true rest 0 := by
  induction Y with
  | nil => rfl
  | cons c Y ih =>
    rw [List.cons_append, repL_plain pc W Nm true c (Y ++ rest) (by simp), hY c (by simp),
      ih (fun d hd => hY d (by simp [hd]))]
    rfl

/-- Whether the last code point of `Y` continues identifiers, or `prev` when `Y` is empty. -/
def lastPart (pc : Array String) : Bool → List String → Bool
  | prev, [] => prev
  | _, c :: Y => lastPart pc (pc.contains c) Y

/-- Skipping the code points of `Y` reads on after it. -/
theorem repL_skip (pc W Nm : Array String) (prev : Bool) (Y rest : List String) :
    repL pc W Nm prev (Y ++ rest) Y.length = repL pc W Nm (lastPart pc prev Y) rest 0 := by
  induction Y generalizing prev with
  | nil => rfl
  | cons c Y ih =>
    simp only [List.cons_append, List.length_cons, repL, lastPart]
    exact ih (pc.contains c)

theorem lastPart_part (pc : Array String) (prev : Bool) (Y : List String) (hY : ∀ c ∈ Y, pc.contains c = true) (hne : Y ≠ []) :
    lastPart pc prev Y = true := by
  induction Y generalizing prev with
  | nil => exact absurd rfl hne
  | cons c Y ih =>
    simp only [lastPart]
    by_cases hY' : Y = []
    · subst hY'; simp only [lastPart]; exact hY c (by simp)
    · exact ih _ (fun d hd => hY d (by simp [hd])) hY'

theorem idAt_end (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) (b : Bool) (s : Nat)
    (h : T.size ≤ i) : Pure.identifierAt T masked st pc i b s = false := by
  rw [Pure.identifierAt, ite_eq_left h]

theorem idAt_cont (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) (s : Nat)
    (h : i < T.size) (hc : Pure.continuesAt T masked pc i = true) :
    Pure.identifierAt T masked st pc i true s = Pure.identifierAt T masked st pc (i + 1) true s := by
  rw [Pure.identifierAt, ite_eq_right (by omega), ite_eq_left (by simp [hc])]

theorem idAt_fresh (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) (b : Bool) (s : Nat)
    (h : i < T.size) (hc : ¬(b = true ∧ Pure.continuesAt T masked pc i = true)) :
    Pure.identifierAt T masked st pc i b s =
      if Pure.startsAt T masked st i = true then (decide (i = s) || Pure.identifierAt T masked st pc (i + 1) true s)
      else Pure.identifierAt T masked st pc (i + 1) false s := by
  rw [Pure.identifierAt, ite_eq_right (by omega), ite_eq_right (by simpa using hc)]
  by_cases hs : Pure.startsAt T masked st i = true
  · rw [ite_eq_left hs, ite_eq_left hs]; simp
  · rw [ite_eq_right hs, ite_eq_right hs]

/-- Reading on inside an identifier reaches its end. -/
theorem idAt_partEnd (T : Array String) (masked : Array Bool) (st pc : Array String) (j s : Nat) :
    Pure.identifierAt T masked st pc j true s = Pure.identifierAt T masked st pc (Pure.partEnd T masked pc j) true s := by
  by_cases h : T.size ≤ j
  · rw [partEnd_ge T masked pc j h, idAt_end _ _ _ _ _ _ _ h, idAt_end _ _ _ _ _ _ _ (le_refl _)]
  · by_cases hc : Pure.continuesAt T masked pc j = true
    · rw [idAt_cont _ _ _ _ _ _ (by omega) hc, partEnd_step T masked pc j (by omega) hc]
      exact idAt_partEnd T masked st pc (j + 1) s
    · rw [partEnd_stop T masked pc j (by omega) hc]
termination_by T.size - j

theorem partEnd_stops (T : Array String) (masked : Array Bool) (pc : Array String) (j : Nat)
    (h : Pure.partEnd T masked pc j < T.size) : ¬Pure.continuesAt T masked pc (Pure.partEnd T masked pc j) = true := by
  by_cases hj : T.size ≤ j
  · rw [partEnd_ge T masked pc j hj] at h; exact absurd h (Nat.lt_irrefl _)
  · by_cases hc : Pure.continuesAt T masked pc j = true
    · rw [partEnd_step T masked pc j (by omega) hc] at h ⊢
      exact partEnd_stops T masked pc (j + 1) h
    · rw [partEnd_stop T masked pc j (by omega) hc]; exact hc
termination_by T.size - j

theorem idAt_stopped (T : Array String) (masked : Array Bool) (st pc : Array String) (e s : Nat)
    (h : T.size ≤ e ∨ ¬Pure.continuesAt T masked pc e = true) :
    Pure.identifierAt T masked st pc e true s = Pure.identifierAt T masked st pc e false s := by
  by_cases he : T.size ≤ e
  · rw [idAt_end _ _ _ _ _ _ _ he, idAt_end _ _ _ _ _ _ _ he]
  · have hc : ¬Pure.continuesAt T masked pc e = true := h.resolve_left he
    rw [idAt_fresh T masked st pc e true s (by omega) (by simp [hc]), idAt_fresh T masked st pc e false s (by omega) (by simp)]

/-- The identifier regex reading from the start and reading from `i` agree on every identifier from `i` on. -/
def synced (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) : Prop :=
  ∀ s, i ≤ s → (Pure.identifierAt T masked st pc 0 false s = true ↔ Pure.identifierAt T masked st pc i false s = true)

theorem synced_zero (T : Array String) (masked : Array Bool) (st pc : Array String) : synced T masked st pc 0 := by
  intro s _; exact Iff.rfl

theorem synced_plain (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) (hs : synced T masked st pc i)
    (h : i < T.size) (ha : ¬Pure.startsAt T masked st i = true) : synced T masked st pc (i + 1) := by
  intro s hs'
  rw [hs s (by omega), idAt_fresh _ _ _ _ _ _ _ h (by simp), ite_eq_right ha]

theorem synced_after (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) (hs : synced T masked st pc i)
    (h : i < T.size) (ha : Pure.startsAt T masked st i = true) : synced T masked st pc (Pure.partEnd T masked pc (i + 1)) := by
  intro s hs'
  have hb := partEnd_bounds T masked pc (i + 1)
  have hlo : i + 1 ≤ (Pure.partEnd T masked pc (i + 1) : Nat) := le_trans (Nat.le_min.mpr ⟨le_refl _, by omega⟩) hb.1
  rw [hs s (by unfold Offset at *; omega), idAt_fresh _ _ _ _ _ _ _ h (by simp), ite_eq_left ha, idAt_partEnd,
    idAt_stopped]
  · have : ¬i = s := by unfold Offset at *; omega
    simp [this]
  · by_cases he : T.size ≤ Pure.partEnd T masked pc (i + 1)
    · left; exact he
    · right
      exact partEnd_stops T masked pc (i + 1) (by unfold Offset at *; omega)

theorem ident_start (T : Array String) (masked : Array Bool) (st pc : Array String) (i : Nat) (hs : synced T masked st pc i)
    (h : i < T.size) (ha : Pure.startsAt T masked st i = true) : Pure.identifierAt T masked st pc 0 false i = true := by
  rw [hs i (le_refl _), idAt_fresh _ _ _ _ _ _ _ h (by simp), ite_eq_left ha]; simp

theorem partEnd_cont (T : Array String) (masked : Array Bool) (pc : Array String) (j t : Nat) (h1 : j ≤ t)
    (h2 : t < Pure.partEnd T masked pc j) : Pure.continuesAt T masked pc t = true := by
  by_cases hj : T.size ≤ j
  · rw [partEnd_ge T masked pc j hj] at h2; omega
  · by_cases hc : Pure.continuesAt T masked pc j = true
    · by_cases e : t = j
      · subst e; exact hc
      · rw [partEnd_step T masked pc j (by omega) hc] at h2
        exact partEnd_cont T masked pc (j + 1) t (by omega) h2
    · rw [partEnd_stop T masked pc j (by omega) hc] at h2; omega
termination_by T.size - j

theorem contains_of_continues (T : Array String) (masked : Array Bool) (pc : Array String) (t : Nat)
    (h : Pure.continuesAt T masked pc t = true) : t < T.size ∧ pc.contains T[t]! = true := by
  unfold Pure.continuesAt at h; simp only [decide_eq_true_eq] at h; exact ⟨h.1, h.2.2.2⟩

theorem contains_of_starts (T : Array String) (masked : Array Bool) (st pc : Array String) (t : Nat)
    (h4 : ∀ c < st.size, pc.contains st[c]! = true) (h : Pure.startsAt T masked st t = true) :
    t < T.size ∧ pc.contains T[t]! = true := by
  unfold Pure.startsAt at h; simp only [decide_eq_true_eq] at h
  refine ⟨h.1, ?_⟩
  obtain ⟨c, hc, he⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp h.2.2.2)
  have := h4 c hc
  rw [getElem!_pos st c hc, he] at this
  exact this

theorem take_drop_join (L : List String) (p q e : Nat) (h1 : p ≤ q) (h2 : q ≤ e) :
    (L.drop p).take (q - p) ++ (L.drop q).take (e - q) = (L.drop p).take (e - p) := by
  have : L.drop q = (L.drop p).drop (q - p) := by rw [List.drop_drop]; congr 1; omega
  rw [this, ← List.take_add]; congr 1; omega

theorem extract_toList (T : Array String) (q e : Nat) : (T.extract q e).toList = (T.toList.drop q).take (e - q) := by
  rw [Array.toList_extract, List.extract_eq_take_drop]

theorem drop_take_one (T : Array String) (q : Nat) (h : q < T.size) : (T.toList.drop q).take (q + 1 - q) = [T[q]!] := by
  rw [drop_cons T q h, show q + 1 - q = 1 by omega]; rfl

/-- The word sits in the text at `p` when it is a prefix of a text slice from `p`. -/
theorem occurs_of_prefix (T W : Array String) (p n : Nat) (h : W.toList <+: (T.toList.drop p).take n) :
    Pure.occursFrom T W p 0 = true := by
  rw [occurs_take]
  have h' := List.prefix_iff_eq_take.mp h
  have hl : W.toList.length ≤ n := by
    have := h.length_le; simp only [List.length_take] at this; omega
  rw [h', List.take_take, show min W.toList.length n = W.toList.length by omega]
  simp

/-- No whole stand-in starts at a code point the stand-in rule keeps: the word is in the text nowhere, and a code point
just before a replaced identifier continues none. -/
theorem no_word (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (K : Nat)
    (W : Array String) (hW : ∀ j < W.size, pc.contains W[j]! = true)
    (h0 : N.size = S.size)
    (h2W : ∀ p ≤ T.size, ¬Pure.occursFrom T W p 0 = true)
    (h3 : ∀ s < T.size, Pure.identifierAt T masked st pc 0 false s = true →
      Pure.entryFrom N (T.extract s (Pure.partEnd T masked pc (s + 1))) 0 < N.size →
      (s = 0 ∨ ¬Pure.identifierPointAt T pc (s - 1) = true) ∧
        ¬Pure.identifierPointAt T pc (Pure.partEnd T masked pc (s + 1)) = true)
    (q : Nat) (hsync : synced T masked st pc q) (p : Nat) (hpq : p < q) (hq : q ≤ T.size) :
    ¬W.toList <+: (T.toList.drop p).take (q - p) ++ flat N S K (chunksFrom T masked st pc N S q 0) := by
  intro hpre
  rw [chunksFrom] at hpre
  by_cases h : T.size ≤ q
  · rw [ite_eq_left h] at hpre
    simp only [flat, List.flatMap_nil, List.append_nil] at hpre
    exact h2W p (by omega) (occurs_of_prefix T W p _ hpre)
  · rw [ite_eq_right h, ite_eq_right (by omega)] at hpre
    have hb := partEnd_bounds T masked pc (q + 1)
    have hlo : q + 1 ≤ (Pure.partEnd T masked pc (q + 1) : Nat) := le_trans (Nat.le_min.mpr ⟨le_refl _, by omega⟩) hb.1
    have hhi : (Pure.partEnd T masked pc (q + 1) : Nat) ≤ T.size := hb.2
    by_cases ha : Pure.startsAt T masked st q = true
    · rw [ite_eq_right (show ¬(¬Pure.startsAt T masked st q = true) by simpa using ha)] at hpre
      by_cases hk : Pure.entryFrom N (T.extract q (Pure.partEnd T masked pc (q + 1))) 0 < N.size ∧
          Pure.entryFrom N (T.extract q (Pure.partEnd T masked pc (q + 1))) 0 < S.size
      · rw [ite_eq_left hk, flat_cons, ← List.append_assoc] at hpre
        -- the code point before the replaced identifier at q continues none, and every code point of the word does
        have hn := (h3 q (by omega) (ident_start T masked st pc q hsync (by omega) ha) hk.1).1
        have hq0 : ¬Pure.identifierPointAt T pc (q - 1) = true := hn.resolve_left (by omega)
        have hlast : ¬pc.contains T[q - 1]! = true := by
          intro hc; apply hq0; unfold Pure.identifierPointAt; simp only [decide_eq_true_eq]; exact ⟨by omega, hc⟩
        by_cases hlen : W.size ≤ q - p
        · apply h2W p (by omega)
          apply occurs_of_prefix T W p (q - p)
          have := List.prefix_iff_eq_take.mp hpre
          rw [List.prefix_iff_eq_take]
          rw [this, List.append_assoc, List.take_append_of_le_length (by simp; omega)]
          simp
        · have hp' := List.prefix_iff_eq_take.mp hpre
          have hUlen : ((T.toList.drop p).take (q - p)).length = q - p := by simp; omega
          have hU : W.toList.take (q - p) = (T.toList.drop p).take (q - p) := by
            rw [hp', List.take_take, show min (q - p) W.toList.length = q - p by simp; omega, List.append_assoc,
              List.take_append_of_le_length (by omega), List.take_of_length_le (by omega)]
          have key : W.toList[q - 1 - p]? = T.toList[q - 1]? := by
            have := congrArg (fun l => l[q - 1 - p]?) hU
            simp only [List.getElem?_take, List.getElem?_drop] at this
            rw [ite_eq_left (by omega), ite_eq_left (by omega), show p + (q - 1 - p) = q - 1 by omega] at this
            exact this
          have hw := hW (q - 1 - p) (by omega)
          rw [← getElem!_toList W, getElem!_pos W.toList _ (by simp; omega)] at hw
          rw [List.getElem?_eq_getElem (by simp; omega), List.getElem?_eq_getElem (by simp; omega)] at key
          injection key with key
          rw [key, ← getElem!_pos T.toList _ (by simp; omega), getElem!_toList] at hw
          exact hlast hw
      · rw [ite_eq_right hk, flat_append, flat_points, chunksFrom_shift,
          show q + 1 + (Pure.partEnd T masked pc (q + 1) - q - 1) = Pure.partEnd T masked pc (q + 1) by
            unfold Offset at *; omega,
          ← List.append_assoc, extract_toList,
          take_drop_join T.toList p q _ (by omega) (by unfold Offset at *; omega)] at hpre
        exact no_word T masked st pc N S K W hW h0 h2W h3 (Pure.partEnd T masked pc (q + 1))
          (synced_after T masked st pc q hsync (by omega) ha) p (by unfold Offset at *; omega) hhi hpre
    · rw [ite_eq_left ha, flat_cons, ← List.append_assoc] at hpre
      have e1 : (T.toList.drop p).take (q - p) ++ piece N S K (Chunk.point T[q]!) = (T.toList.drop p).take (q + 1 - p) := by
        rw [show piece N S K (Chunk.point T[q]!) = [T[q]!] from rfl, ← drop_take_one T q (by omega),
          take_drop_join T.toList p q (q + 1) (by omega) (by omega)]
      rw [e1] at hpre
      exact no_word T masked st pc N S K W hW h0 h2W h3 (q + 1) (synced_plain T masked st pc q hsync (by omega) ha) p
        (by omega) (by omega) hpre
termination_by T.size - q
decreasing_by all_goals (unfold Offset at *; omega)

theorem extract_cons_toList (T : Array String) (q e : Nat) (h1 : q < e) (h2 : e ≤ T.size) :
    (T.extract q e).toList = T[q]! :: (T.extract (q + 1) e).toList := by
  rw [extract_toList, extract_toList, drop_cons T q (by omega), show e - q = (e - (q + 1)) + 1 by omega, List.take_succ_cons]

theorem mem_extract (T : Array String) (a b : Nat) (c : String) (h : c ∈ (T.extract a b).toList) :
    ∃ j, a ≤ j ∧ j < b ∧ j < T.size ∧ T[j]! = c := by
  rw [extract_toList] at h
  obtain ⟨i, hi, he⟩ := List.mem_iff_getElem.mp h
  simp only [List.length_take, List.length_drop, Array.length_toList] at hi
  refine ⟨a + i, by omega, by omega, by omega, ?_⟩
  rw [← he, List.getElem_take, List.getElem_drop, getElem!_pos T (a + i) (by omega)]
  simp

theorem samePointsFrom_refl (a : Array String) (j : Nat) : Pure.samePointsFrom a a j = true := by
  by_cases hj : a.size ≤ j
  · exact samePointsFrom_end a a j rfl hj
  · rw [samePointsFrom_step a a j rfl (by omega)]; simp [samePointsFrom_refl a (j + 1)]
termination_by a.size - j

/-- A run of identifier code points other than the word, followed by one that continues none, holds no whole word at its start. -/
theorem not_whole_at (pc : Array String) (W : List String) (X F : List String) (hW : ∀ c ∈ W, pc.contains c = true)
    (hX : ∀ c ∈ X, pc.contains c = true) (hne : X ≠ W) (hF : nextOk pc F = true) :
    ¬((X ++ F).take W.length = W ∧ nextOk pc ((X ++ F).drop W.length) = true) := by
  rintro ⟨ht, hok⟩
  by_cases hl : W.length ≤ X.length
  · rw [List.take_append_of_le_length hl] at ht
    by_cases e : W.length = X.length
    · rw [e, List.take_length] at ht; exact hne ht
    · have hlt : W.length < X.length := by omega
      rw [List.drop_append_of_le_length hl, List.drop_eq_getElem_cons hlt, List.cons_append] at hok
      simp only [nextOk, List.head?_cons] at hok
      have := hX _ (List.getElem_mem hlt)
      rw [this] at hok
      exact absurd hok (by decide)
  · rw [List.take_append, List.take_of_length_le (by omega)] at ht
    cases F with
    | nil =>
      have := congrArg List.length ht; simp at this; omega
    | cons d F =>
      have hd : d ∈ W := by
        rw [← ht]; rw [show W.length - X.length = (W.length - X.length - 1) + 1 by omega, List.take_succ_cons]; simp
      simp only [nextOk, List.head?_cons] at hF
      rw [hW d hd] at hF
      exact absurd hF (by decide)

theorem chunksFrom_point (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (e : Nat)
    (h : e < T.size) (ha : ¬Pure.startsAt T masked st e = true) :
    chunksFrom T masked st pc N S e 0 = .point T[e]! :: chunksFrom T masked st pc N S (e + 1) 0 := by
  rw [chunksFrom, ite_eq_right (by omega), ite_eq_right (by omega), ite_eq_left ha]

/-- After a replaced identifier comes a code point that continues none, or the text's end. -/
theorem next_after (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (K e : Nat)
    (h4 : ∀ c < st.size, pc.contains st[c]! = true) (hn : ¬Pure.identifierPointAt T pc e = true) :
    nextOk pc (flat N S K (chunksFrom T masked st pc N S e 0)) = true := by
  by_cases he : T.size ≤ e
  · rw [chunksFrom_end _ _ _ _ _ _ _ _ he]; rfl
  · have hc : ¬pc.contains T[e]! = true := by
      intro hc; apply hn; unfold Pure.identifierPointAt; simp only [decide_eq_true_eq]; exact ⟨by omega, hc⟩
    have ha : ¬Pure.startsAt T masked st e = true := fun ha => hc (contains_of_starts T masked st pc e h4 ha).2
    rw [chunksFrom_point _ _ _ _ _ _ _ (by omega) ha, flat_cons]
    simp only [piece, List.cons_append, nextOk, List.head?_cons]
    cases hcc : pc.contains T[e]! with
    | true => exact absurd hcc hc
    | false => rfl

/-- Reading back one entry's stand-ins turns exactly the pieces that are that stand-in into its name. -/
theorem step (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String)) (K : Nat)
    (hK : K < S.size) (h0 : N.size = S.size)
    (h4 : ∀ c < st.size, pc.contains st[c]! = true)
    (h1 : ∀ m < S.size, 0 < S[m]!.size ∧ ∀ j < S[m]!.size, pc.contains S[m]![j]! = true)
    (h1b : ∀ (m l : ℕ), m < l → l < S.size → ¬Pure.samePointsFrom S[m]! S[l]! 0 = true)
    (h2 : ∀ (m p : ℕ), m < S.size → p ≤ T.size → ¬Pure.occursFrom T S[m]! p 0 = true)
    (h3 : ∀ s < T.size, Pure.identifierAt T masked st pc 0 false s = true →
      Pure.entryFrom N (T.extract s (Pure.partEnd T masked pc (s + 1))) 0 < N.size →
      (s = 0 ∨ ¬Pure.identifierPointAt T pc (s - 1) = true) ∧
        ¬Pure.identifierPointAt T pc (Pure.partEnd T masked pc (s + 1)) = true)
    (q : Nat) (hq : q ≤ T.size) (hsync : synced T masked st pc q) :
    repL pc S[K]! N[K]! (decide (q ≠ 0) && pc.contains T[q - 1]!) (flat N S K (chunksFrom T masked st pc N S q 0)) 0 =
      flat N S (K + 1) (chunksFrom T masked st pc N S q 0) := by
  have hWpart : ∀ j < S[K]!.size, pc.contains S[K]![j]! = true := (h1 K hK).2
  have hWmem : ∀ c ∈ S[K]!.toList, pc.contains c = true := by
    intro c hc
    obtain ⟨j, hj, he⟩ := List.mem_iff_getElem.mp hc
    have := hWpart j (by simpa using hj)
    rw [← getElem!_toList, getElem!_pos _ j hj, he] at this
    exact this
  have h2W : ∀ p ≤ T.size, ¬Pure.occursFrom T S[K]! p 0 = true := fun p hp => h2 K p hK hp
  by_cases h : T.size ≤ q
  · rw [chunksFrom_end _ _ _ _ _ _ _ _ h]; rfl
  · have hb := partEnd_bounds T masked pc (q + 1)
    have hlo : q + 1 ≤ (Pure.partEnd T masked pc (q + 1) : Nat) := le_trans (Nat.le_min.mpr ⟨le_refl _, by omega⟩) hb.1
    have hhi : (Pure.partEnd T masked pc (q + 1) : Nat) ≤ T.size := hb.2
    have hshift : q + 1 + (Pure.partEnd T masked pc (q + 1) - q - 1) = Pure.partEnd T masked pc (q + 1) := by
      unfold Offset at *; omega
    -- the code point before the end of an identifier starting at q continues identifiers
    have hlastpart : Pure.startsAt T masked st q = true →
        (decide (Pure.partEnd T masked pc (q + 1) ≠ 0) && pc.contains T[Pure.partEnd T masked pc (q + 1) - 1]!) = true := by
      intro ha
      by_cases e : (Pure.partEnd T masked pc (q + 1) : Nat) = q + 1
      · rw [e, Nat.add_sub_cancel]
        have := (contains_of_starts T masked st pc q h4 ha).2
        simpa using this
      · have hc := partEnd_cont T masked pc (q + 1) (Pure.partEnd T masked pc (q + 1) - 1) (by unfold Offset at *; omega)
          (by unfold Offset at *; omega)
        have : Pure.partEnd T masked pc (q + 1) ≠ 0 := by unfold Offset at *; omega
        have h' := (contains_of_continues T masked pc _ hc).2
        simpa [this] using h'
    by_cases ha : Pure.startsAt T masked st q = true
    · have hsyncE := synced_after T masked st pc q hsync (by omega) ha
      have ih := step T masked st pc N S K hK h0 h4 h1 h1b h2 h3 (Pure.partEnd T masked pc (q + 1)) hhi hsyncE
      rw [hlastpart ha] at ih
      rw [chunksFrom, ite_eq_right h, ite_eq_right (by omega), ite_eq_right (show ¬(¬Pure.startsAt T masked st q = true) by simpa using ha)]
      by_cases hk : Pure.entryFrom N (T.extract q (Pure.partEnd T masked pc (q + 1))) 0 < N.size ∧
          Pure.entryFrom N (T.extract q (Pure.partEnd T masked pc (q + 1))) 0 < S.size
      · rw [ite_eq_left hk, flat_cons, flat_cons, chunksFrom_shift, hshift]
        generalize hkdef : Pure.entryFrom N (T.extract q (Pure.partEnd T masked pc (q + 1))) 0 = k at hk
        have hid := ident_start T masked st pc q hsync (by omega) ha
        have h3' := h3 q (by omega) hid (by rw [hkdef]; exact hk.1)
        have hprev : (decide (q ≠ 0) && pc.contains T[q - 1]!) = false := by
          rcases h3'.1 with h0' | hn
          · simp [h0']
          · cases hc : pc.contains T[q - 1]! with
            | false => simp
            | true =>
              exfalso; apply hn; unfold Pure.identifierPointAt; simp only [decide_eq_true_eq]
              exact ⟨by omega, hc⟩
        have hnext := next_after T masked st pc N S K (Pure.partEnd T masked pc (q + 1)) h4 h3'.2
        have hNk : k < K → (N[k]!).toList = (T.extract q (Pure.partEnd T masked pc (q + 1))).toList := by
          intro _
          have := samePointsFrom_same _ _ (entryFrom_found N _ 0 (by rw [hkdef]; exact hk.1))
          rw [hkdef] at this; rw [this]
        have hXpart : ∀ c ∈ piece N S K (.ident k), pc.contains c = true := by
          intro c hc
          simp only [piece] at hc
          split at hc
          · rename_i hlt
            rw [hNk hlt] at hc
            obtain ⟨j, hj1, hj2, _, he⟩ := mem_extract T _ _ c hc
            rw [← he]
            by_cases e : j = q
            · subst e; exact (contains_of_starts T masked st pc j h4 ha).2
            · exact (contains_of_continues T masked pc j (partEnd_cont T masked pc (q + 1) j (by omega) hj2)).2
          · obtain ⟨j, hj, he⟩ := List.mem_iff_getElem.mp hc
            have := (h1 k hk.2).2 j (by simpa using hj)
            rw [← getElem!_toList, getElem!_pos _ j hj, he] at this
            exact this
        have hXne : piece N S K (.ident k) ≠ [] := by
          simp only [piece]
          split
          · rename_i hlt
            rw [hNk hlt, extract_cons_toList T q _ (by unfold Offset at *; omega) hhi]; simp
          · have := (h1 k hk.2).1
            intro he; rw [Array.toList_eq_nil_iff] at he; rw [he] at this; simp at this
        obtain ⟨c, X', hX⟩ : ∃ c X', piece N S K (.ident k) = c :: X' := by
          cases hc : piece N S K (.ident k) with
          | nil => exact absurd hc hXne
          | cons c X' => exact ⟨c, X', rfl⟩
        have hcpart : pc.contains c = true := hXpart c (by rw [hX]; simp)
        have hX'part : ∀ d ∈ X', pc.contains d = true := fun d hd => hXpart d (by rw [hX]; simp [hd])
        have hlast : lastPart pc (pc.contains c) X' = true := by
          by_cases hX'e : X' = []
          · rw [hX'e]; exact hcpart
          · exact lastPart_part pc _ X' hX'part hX'e
        rw [hX, hprev, List.cons_append]
        by_cases hkK : k = K
        · subst hkK
          have hW : S[k]!.toList = c :: X' := by rw [← hX]; simp [piece]
          rw [repL_whole]
          · rw [show S[k]!.size - 1 = X'.length by rw [← Array.length_toList, hW]; simp, repL_skip, hlast, ih]
            simp [piece]
          · refine ⟨(h1 k hk.2).1, rfl, ?_, ?_⟩
            · rw [← List.cons_append, ← hW, ← Array.length_toList, List.take_left' rfl]
            · rw [← List.cons_append, ← hW, ← Array.length_toList, List.drop_left' rfl]; exact hnext
        · have hne : c :: X' ≠ S[K]!.toList := by
            rw [← hX]
            simp only [piece]
            split
            · rename_i hlt
              rw [hNk hlt]
              intro he
              apply h2W q (by omega)
              rw [occurs_take]
              have hl : S[K]!.size = Pure.partEnd T masked pc (q + 1) - q := by
                have := congrArg List.length he; simp at this; unfold Offset at *; omega
              rw [← he, hl, extract_toList]
            · rename_i hge
              intro he
              have hlt : K < k := by unfold Offset at *; omega
              have := Array.toList_inj.mp he
              apply h1b K k hlt hk.2
              rw [← this]; exact samePointsFrom_refl _ 0
          rw [repL_plain]
          · rw [hcpart, repL_partrun _ _ _ _ _ hX'part, ih]
            have hp : piece N S (K + 1) (.ident k) = piece N S K (.ident k) := by
              simp only [piece]
              by_cases hlt : k < K
              · rw [ite_eq_left hlt, ite_eq_left (by unfold Offset at *; omega)]
              · rw [ite_eq_right hlt, ite_eq_right (by unfold Offset at *; omega)]
            rw [hp, hX]; simp
          · rintro ⟨_, _, ht, hok⟩
            rw [← List.cons_append] at ht hok
            exact not_whole_at pc S[K]!.toList (c :: X') _ hWmem (by rw [← hX]; exact hXpart) hne hnext
              ⟨by simpa using ht, by simpa using hok⟩
      · rw [ite_eq_right hk, flat_append, flat_append, flat_points, flat_points, chunksFrom_shift, hshift,
          extract_cons_toList T q _ (by unfold Offset at *; omega) hhi, List.cons_append]
        have hY : ∀ c ∈ (T.extract (q + 1) (Pure.partEnd T masked pc (q + 1))).toList, pc.contains c = true := by
          intro c hc
          obtain ⟨j, hj1, hj2, _, he⟩ := mem_extract T _ _ c hc
          rw [← he]; exact (contains_of_continues T masked pc j (partEnd_cont T masked pc (q + 1) j hj1 hj2)).2
        have hU : (T.toList.drop q).take (Pure.partEnd T masked pc (q + 1) - q) ++
            flat N S K (chunksFrom T masked st pc N S (Pure.partEnd T masked pc (q + 1)) 0) =
            T[q]! :: ((T.extract (q + 1) (Pure.partEnd T masked pc (q + 1))).toList ++
              flat N S K (chunksFrom T masked st pc N S (Pure.partEnd T masked pc (q + 1)) 0)) := by
          rw [← extract_toList, extract_cons_toList T q _ (by unfold Offset at *; omega) hhi]; rfl
        rw [repL_plain _ _ _ _ _ _ (fun ⟨_, _, ht, _⟩ => no_word T masked st pc N S K S[K]! hWpart h0 h2W h3
          (Pure.partEnd T masked pc (q + 1)) hsyncE q (by unfold Offset at *; omega) hhi
          (by rw [hU]; exact List.prefix_iff_eq_take.mpr ht.symm)),
          (contains_of_starts T masked st pc q h4 ha).2, repL_partrun _ _ _ _ _ hY, ih]
        simp only [List.cons_append]
    · have hsync1 := synced_plain T masked st pc q hsync (by omega) ha
      have ih := step T masked st pc N S K hK h0 h4 h1 h1b h2 h3 (q + 1) (by omega) hsync1
      rw [show (decide (q + 1 ≠ 0) && pc.contains T[q + 1 - 1]!) = pc.contains T[q]! by simp] at ih
      rw [chunksFrom_point T masked st pc N S q (by omega) ha, flat_cons, flat_cons]
      simp only [piece, List.singleton_append]
      have hpre : ∀ F : List String, (T[q]! :: F).take S[K]!.size = S[K]!.toList →
          S[K]!.toList <+: (T.toList.drop q).take (q + 1 - q) ++ F := by
        intro F ht
        rw [drop_take_one T q (by omega), List.singleton_append]
        exact List.prefix_iff_eq_take.mpr (by simpa using ht.symm)
      rw [repL_plain _ _ _ _ _ _ (fun ⟨_, _, ht, _⟩ => no_word T masked st pc N S K S[K]! hWpart h0 h2W h3
          (q + 1) hsync1 q (by omega) (by omega) (hpre _ ht)), ih]
termination_by T.size - q
decreasing_by all_goals (unfold Offset at *; omega)

theorem readBack_fill (T : Array String) (masked : Array Bool) (st pc : Array String) (N S : Array (Array String))
    (h0 : N.size = S.size)
    (h4 : ∀ c < st.size, pc.contains st[c]! = true)
    (h1 : ∀ m < S.size, 0 < S[m]!.size ∧ ∀ j < S[m]!.size, pc.contains S[m]![j]! = true)
    (h1b : ∀ (m l : ℕ), m < l → l < S.size → ¬Pure.samePointsFrom S[m]! S[l]! 0 = true)
    (h2 : ∀ (m p : ℕ), m < S.size → p ≤ T.size → ¬Pure.occursFrom T S[m]! p 0 = true)
    (h3 : ∀ s < T.size, Pure.identifierAt T masked st pc 0 false s = true →
      Pure.entryFrom N (T.extract s (Pure.partEnd T masked pc (s + 1))) 0 < N.size →
      (s = 0 ∨ ¬Pure.identifierPointAt T pc (s - 1) = true) ∧
        ¬Pure.identifierPointAt T pc (Pure.partEnd T masked pc (s + 1)) = true)
    (K : Nat) (arr : Array String) (harr : arr.toList = flat N S K (chunksFrom T masked st pc N S 0 0)) :
    Pure.readBackFrom arr pc N S K = T := by
  by_cases hK : S.size ≤ K ∨ N.size ≤ K
  · rw [readBackFrom_end _ _ _ _ _ hK]
    apply Array.toList_inj.mp
    rw [harr, chunks_all T masked st pc N S K 0 (by omega)]
    simp
  · rw [readBackFrom_step _ _ _ _ _ (by omega) (by omega)]
    apply readBack_fill T masked st pc N S h0 h4 h1 h1b h2 h3 (K + 1)
    rw [replacedFrom_repL arr pc S[K]! N[K]! 0 0 (by omega), List.drop_zero, harr]
    have := step T masked st pc N S K (by omega) h0 h4 h1 h1b h2 h3 0 (by omega) (synced_zero T masked st pc)
    simpa using this
termination_by S.size - K

/-- Reading back what the stand-in rule wrote gives the text again. -/
theorem round_trip (text : Array String) (masked : Array Bool) (startChars partChars : Array String)
    (names standIns : Array (Array String))
    (h0 : names.size = standIns.size)
    (h4 : ∀ c < startChars.size, partChars.contains startChars[c]! = true)
    (h1 : ∀ m < standIns.size, 0 < standIns[m]!.size ∧ ∀ j < standIns[m]!.size, partChars.contains standIns[m]![j]! = true)
    (h1b : ∀ (m l : ℕ), m < l → l < standIns.size → ¬Pure.samePointsFrom standIns[m]! standIns[l]! 0 = true)
    (h2 : ∀ (m p : ℕ), m < standIns.size → p ≤ text.size → ¬Pure.occursFrom text standIns[m]! p 0 = true)
    (h3 : ∀ s < text.size, Pure.identifierAt text masked startChars partChars 0 false s = true →
      Pure.entryFrom names (text.extract s (Pure.partEnd text masked partChars (s + 1))) 0 < names.size →
      (s = 0 ∨ ¬Pure.identifierPointAt text partChars (s - 1) = true) ∧
        ¬Pure.identifierPointAt text partChars (Pure.partEnd text masked partChars (s + 1)) = true) :
    Pure.readBackFrom (Pure.standInFrom text masked startChars partChars names standIns 0 0) partChars names standIns 0 = text :=
  readBack_fill text masked startChars partChars names standIns h0 h4 h1 h1b h2 h3 0 _
    (standInFrom_chunks text masked startChars partChars names standIns 0 0)

end AsciiRules
