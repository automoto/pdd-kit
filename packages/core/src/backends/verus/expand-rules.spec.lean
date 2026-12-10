import «expand-rules.types»

set_option linter.unusedSimpArgs false

/-!
Lemmas for the proofs of `expand-rules.ts`: how a count of keys grows by one key, and how a statement about every index
or some index below `k + 1` splits.
-/

namespace ExpandRules

theorem countIn_zero (keys : Array String) (key : String) : Pure.countIn keys key 0 = 0 := by
  rw [Pure.countIn]; simp

theorem countIn_succ (keys : Array String) (key : String) (n : Nat) :
    Pure.countIn keys key (n + 1) = Pure.countIn keys key n + (if keys[n]! = key then 1 else 0) := by
  rw [Pure.countIn]; simp

theorem countIn_nonneg (keys : Array String) (key : String) (n : Nat) : 0 ≤ Pure.countIn keys key n := by
  induction n with
  | zero => rw [countIn_zero]
  | succ n ih => rw [countIn_succ]; split <;> omega

/-- A statement about every index below `k + 1` is one about every index below `k` and one about `k`. -/
theorem forall_lt_succ_iff (k : Nat) (P : Nat → Prop) : (∀ j < k + 1, P j) ↔ (∀ j < k, P j) ∧ P k := by
  constructor
  · intro h; exact ⟨fun j hj => h j (by omega), h k (by omega)⟩
  · rintro ⟨h, hk⟩ j hj
    rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hj | rfl
    · exact h j hj
    · exact hk

/-- A statement about some index below `k + 1` is one about some index below `k`, or one about `k`. -/
theorem exists_lt_succ_iff (k : Nat) (P : Nat → Prop) : (∃ j < k + 1, P j) ↔ (∃ j < k, P j) ∨ P k := by
  constructor
  · rintro ⟨j, hj, h⟩
    rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hj | rfl
    · exact Or.inl ⟨j, hj, h⟩
    · exact Or.inr h
  · rintro (⟨j, hj, h⟩ | h)
    · exact ⟨j, by omega, h⟩
    · exact ⟨k, by omega, h⟩

/-- What a map of counts says of `a` once `k` is set to `v`: `v` for `k`, and what it said before for any other key. -/
theorem count_insert (m : Std.HashMap String Int) (k a : String) (v : Int) :
    (if (m.insert k v).contains a then (m.insert k v)[a]! else 0) =
      if k = a then v else (if m.contains a then m[a]! else 0) := by
  by_cases h : k = a
  · subst h; simp [Std.HashMap.contains_insert, Std.HashMap.getElem!_insert]
  · simp [Std.HashMap.contains_insert, Std.HashMap.getElem!_insert, h]

theorem count_empty (a : String) :
    (if (∅ : Std.HashMap String Int).contains a then (∅ : Std.HashMap String Int)[a]! else 0) = 0 := by
  simp

/-- Counting the build's keys: one more item of `plain[k]`. -/
theorem count_step_up (m : Std.HashMap String Int) (plain : Array String) (k : Nat)
    (h : ∀ key, (if m.contains key then m[key]! else 0) = Pure.countIn plain key k) :
    ∀ key, (if (m.insert plain[k]! ((if m.contains plain[k]! then m[plain[k]!]! else 0) + 1)).contains key then
        (m.insert plain[k]! ((if m.contains plain[k]! then m[plain[k]!]! else 0) + 1))[key]! else 0) =
      Pure.countIn plain key (k + 1) := by
  intro key
  rw [count_insert, countIn_succ, ← h key]
  by_cases hk : plain[k]! = key
  · subst hk; simp
  · simp [hk]

/-- Once every key of the build is counted, the counts are what is left before any of the verifier's is matched. -/
theorem count_start (m : Std.HashMap String Int) (plain verifier : Array String) (k : Nat)
    (hk1 : k ≤ plain.size) (hk2 : ¬k < plain.size)
    (h : ∀ key, (if m.contains key then m[key]! else 0) = Pure.countIn plain key k) :
    ∀ key, (if m.contains key then m[key]! else 0) =
      max (Int.ofNat 0) (Pure.countIn plain key plain.size - Pure.countIn verifier key 0) := by
  intro key
  have hk : k = plain.size := by omega
  subst hk
  rw [h key, countIn_zero]
  have := countIn_nonneg plain key plain.size
  simp only [Int.ofNat_eq_natCast, Nat.cast_ofNat, Int.sub_zero]
  omega

/-- Matching the verifier's item `i` against a count above zero takes one. -/
theorem count_step_down (m : Std.HashMap String Int) (plain verifier : Array String) (i : Nat)
    (h : ∀ key, (if m.contains key then m[key]! else 0) =
      max (Int.ofNat 0) (Pure.countIn plain key plain.size - Pure.countIn verifier key i))
    (hpos : 0 < (if m.contains verifier[i]! then m[verifier[i]!]! else 0)) :
    ∀ key, (if (m.insert verifier[i]! ((if m.contains verifier[i]! then m[verifier[i]!]! else 0) - 1)).contains key then
        (m.insert verifier[i]! ((if m.contains verifier[i]! then m[verifier[i]!]! else 0) - 1))[key]! else 0) =
      max (Int.ofNat 0) (Pure.countIn plain key plain.size - Pure.countIn verifier key (i + 1)) := by
  intro key
  rw [count_insert, countIn_succ]
  by_cases hk : verifier[i]! = key
  · subst hk
    have hv := h verifier[i]!
    simp only [↓reduceIte, Int.ofNat_eq_natCast, Nat.cast_ofNat] at hv hpos ⊢
    omega
  · have hv := h key
    simp only [hk, ↓reduceIte, Int.ofNat_eq_natCast, Nat.cast_ofNat, Int.add_zero] at hv ⊢
    exact hv

/-- The verifier's item `i` with no count left matches nothing and changes no count. -/
theorem count_step_keep (m : Std.HashMap String Int) (plain verifier : Array String) (i : Nat)
    (h : ∀ key, (if m.contains key then m[key]! else 0) =
      max (Int.ofNat 0) (Pure.countIn plain key plain.size - Pure.countIn verifier key i))
    (hz : ¬0 < (if m.contains verifier[i]! then m[verifier[i]!]! else 0)) :
    ∀ key, (if m.contains key then m[key]! else 0) =
      max (Int.ofNat 0) (Pure.countIn plain key plain.size - Pure.countIn verifier key (i + 1)) := by
  intro key
  rw [countIn_succ]
  by_cases hk : verifier[i]! = key
  · subst hk
    have hv := h verifier[i]!
    simp only [↓reduceIte, Int.ofNat_eq_natCast, Nat.cast_ofNat] at hv hz ⊢
    omega
  · have hv := h key
    simp only [hk, ↓reduceIte, Int.ofNat_eq_natCast, Nat.cast_ofNat, Int.add_zero] at hv ⊢
    exact hv

theorem push_lt {α : Type} [Inhabited α] (a : Array α) (x : α) (j : Nat) (h : j < a.size) : (a.push x)[j]! = a[j]! := by
  rw [getElem!_pos (a.push x) j (by simp; omega), getElem!_pos a j h, Array.getElem_push_lt h]

theorem push_size {α : Type} [Inhabited α] (a : Array α) (x : α) : (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

/-- A statement about every item of an array grown by one is one about every item before and one about the new one. -/
theorem push_forall {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (hk : a.size = k) (P : Nat → α → Prop)
    (h : ∀ j < k, P j a[j]!) (hx : P k x) : ∀ j < k + 1, P j (a.push x)[j]! := by
  intro j hj
  rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hj | rfl
  · rw [push_lt a x j (by omega)]; exact h j hj
  · rw [← hk, push_size]; rw [hk]; exact hx

/-- Which keys have been reported, once the build's item `k` is. -/
theorem reported_step (r : Std.HashSet String) (plain : Array String) (k : Nat)
    (h : ∀ key, r.contains key = true ↔ 0 < Pure.countIn plain key k) :
    ∀ key, (r.insert plain[k]!).contains key = true ↔ 0 < Pure.countIn plain key (k + 1) := by
  intro key
  rw [Std.HashSet.contains_insert, countIn_succ]
  have := countIn_nonneg plain key k
  by_cases hk : plain[k]! = key
  · subst hk; simp; omega
  · simp [hk, h key]

theorem reported_keep (r : Std.HashSet String) (plain : Array String) (k : Nat)
    (h : ∀ key, r.contains key = true ↔ 0 < Pure.countIn plain key k) (hin : r.contains plain[k]! = true) :
    ∀ key, r.contains key = true ↔ 0 < Pure.countIn plain key (k + 1) := by
  intro key
  rw [countIn_succ]
  have := countIn_nonneg plain key k
  by_cases hk : plain[k]! = key
  · subst hk; have := (h plain[k]!).mp hin; simp [hin]; omega
  · simp [hk, h key]

/-- The build's item `k`, its key not yet reported: what the verifier lacks of that key. -/
theorem counts_push_new (left : Std.HashMap String Int) (reported : Std.HashSet String) (plain verifier : Array String)
    (counts : Array Int) (k : Nat) (h6 : counts.size = k)
    (h7 : ∀ key, reported.contains key = true ↔ 0 < Pure.countIn plain key k)
    (h8 : ∀ key, (if left.contains key then left[key]! else 0) =
      max (Int.ofNat 0) (Pure.countIn plain key plain.size - Pure.countIn verifier key verifier.size))
    (h9 : ∀ j < k, counts[j]! = if Pure.countIn plain plain[j]! j = 0 then
      max (Int.ofNat 0) (Pure.countIn plain plain[j]! plain.size - Pure.countIn verifier plain[j]! verifier.size) else 0)
    (hc : ¬reported.contains plain[k]! = true) :
    ∀ j < k + 1, (counts.push (if left.contains plain[k]! then left[plain[k]!]! else 0))[j]! =
      if Pure.countIn plain plain[j]! j = 0 then
        max (Int.ofNat 0) (Pure.countIn plain plain[j]! plain.size - Pure.countIn verifier plain[j]! verifier.size) else 0 := by
  apply push_forall counts _ k h6
    (fun j x => x = if Pure.countIn plain plain[j]! j = 0 then
      max (Int.ofNat 0) (Pure.countIn plain plain[j]! plain.size - Pure.countIn verifier plain[j]! verifier.size) else 0) h9
  have hn := countIn_nonneg plain plain[k]! k
  have hz : Pure.countIn plain plain[k]! k = 0 := by
    have := (not_congr (h7 plain[k]!)).mp hc; omega
  simp only [hz, ↓reduceIte]
  exact h8 plain[k]!

/-- The build's item `k`, its key already reported: none. -/
theorem counts_push_seen (reported : Std.HashSet String) (plain verifier : Array String)
    (counts : Array Int) (k : Nat) (h6 : counts.size = k)
    (h7 : ∀ key, reported.contains key = true ↔ 0 < Pure.countIn plain key k)
    (h9 : ∀ j < k, counts[j]! = if Pure.countIn plain plain[j]! j = 0 then
      max (Int.ofNat 0) (Pure.countIn plain plain[j]! plain.size - Pure.countIn verifier plain[j]! verifier.size) else 0)
    (hc : reported.contains plain[k]! = true) :
    ∀ j < k + 1, (counts.push 0)[j]! =
      if Pure.countIn plain plain[j]! j = 0 then
        max (Int.ofNat 0) (Pure.countIn plain plain[j]! plain.size - Pure.countIn verifier plain[j]! verifier.size) else 0 := by
  apply push_forall counts _ k h6
    (fun j x => x = if Pure.countIn plain plain[j]! j = 0 then
      max (Int.ofNat 0) (Pure.countIn plain plain[j]! plain.size - Pure.countIn verifier plain[j]! verifier.size) else 0) h9
  have hp := (h7 plain[k]!).mp hc
  have hz : ¬Pure.countIn plain plain[k]! k = 0 := by omega
  simp only [hz, ↓reduceIte]

/-- How many paths a use tree's reading yields from `i` on: as many as leavesFrom counts, braces open one deeper than the root. -/
theorem pathsFrom_size (tree : String) (n : Nat) : ∀ (i : Nat) (prefixes : Array String) (segment : String),
    tree.length - i ≤ n → 1 ≤ prefixes.size →
    (Pure.pathsFrom tree i prefixes segment).size = Pure.leavesFrom tree i (prefixes.size - 1) segment := by
  induction n with
  | zero =>
    intro i prefixes segment hn hp
    have hi : i ≥ tree.length := by omega
    rw [Pure.pathsFrom, Pure.leavesFrom]
    simp only [hi, ↓reduceIte]
    split_ifs <;> simp_all
  | succ n ih =>
    intro i prefixes segment hn hp
    rw [Pure.pathsFrom, Pure.leavesFrom]
    by_cases hi : i ≥ tree.length
    · simp only [hi, ↓reduceIte]
      split_ifs <;> simp_all
    · have hn' : tree.length - (i + 1) ≤ n := by omega
      simp only [hi, ↓reduceIte]
      split_ifs <;> (try simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at *) <;>
        first
          | (rw [ih _ _ _ hn' (by simp; omega)]; simp_all; done)
          | (rw [ih _ _ _ hn' (by simp; omega)]; simp; omega)
          | (rw [ih _ _ _ hn' (by simp; omega)])
          | simp_all
          | omega

theorem useTree_size (tree : String) : (Pure.pathsFrom tree 0 #[""] "").size = Pure.leavesFrom tree 0 0 "" := by
  rw [pathsFrom_size tree tree.length 0 #[""] "" (by omega) (by simp)]
  simp

/-! How the use tree reading `pathsFrom` reads one character, branch by branch. -/

theorem pathsFrom_end (tree : String) (i : Nat) (prefixes : Array String) (segment : String) (hi : ¬i < tree.length) :
    Pure.pathsFrom tree i prefixes segment =
      if segment = "" then #[] else #[prefixes[prefixes.size - 1]! ++ segment] := by
  rw [Pure.pathsFrom]; simp [show i ≥ tree.length by omega]

theorem pathsFrom_open (tree : String) (i : Nat) (prefixes : Array String) (segment : String) (hi : i < tree.length)
    (hc : JSString.slice tree (↑i) (↑i + 1) = "{") :
    Pure.pathsFrom tree i prefixes segment =
      Pure.pathsFrom tree (i + 1)
        (prefixes.push (if Pure.withoutTrailingColons (prefixes[prefixes.size - 1]! ++ segment) = "" then ""
          else Pure.withoutTrailingColons (prefixes[prefixes.size - 1]! ++ segment) ++ "::")) "" := by
  rw [Pure.pathsFrom]; simp [show ¬i ≥ tree.length by omega, hc]

theorem pathsFrom_comma (tree : String) (i : Nat) (prefixes : Array String) (segment : String) (hi : i < tree.length)
    (hc : JSString.slice tree (↑i) (↑i + 1) = ",") :
    Pure.pathsFrom tree i prefixes segment =
      (if segment = "" then #[] else #[if segment = "self" then Pure.withoutTrailingColons prefixes[prefixes.size - 1]!
        else prefixes[prefixes.size - 1]! ++ segment]) ++ Pure.pathsFrom tree (i + 1) prefixes "" := by
  rw [Pure.pathsFrom]; simp [show ¬i ≥ tree.length by omega, hc]

theorem pathsFrom_close_root (tree : String) (i : Nat) (prefixes : Array String) (segment : String)
    (hi : i < tree.length) (hc : JSString.slice tree (↑i) (↑i + 1) = "}") (hp : prefixes.size = 1) :
    Pure.pathsFrom tree i prefixes segment =
      if segment = "" then #[] else #[if segment = "self" then Pure.withoutTrailingColons prefixes[prefixes.size - 1]!
        else prefixes[prefixes.size - 1]! ++ segment] := by
  rw [Pure.pathsFrom]; simp [show ¬i ≥ tree.length by omega, hc, hp]

theorem pathsFrom_close (tree : String) (i : Nat) (prefixes : Array String) (segment : String)
    (hi : i < tree.length) (hc : JSString.slice tree (↑i) (↑i + 1) = "}") (hp : ¬prefixes.size = 1) :
    Pure.pathsFrom tree i prefixes segment =
      (if segment = "" then #[] else #[if segment = "self" then Pure.withoutTrailingColons prefixes[prefixes.size - 1]!
        else prefixes[prefixes.size - 1]! ++ segment]) ++
        Pure.pathsFrom tree (i + 1) (prefixes.extract 0 (prefixes.size - 1)) "" := by
  rw [Pure.pathsFrom]; simp [show ¬i ≥ tree.length by omega, hc, hp]

theorem pathsFrom_char (tree : String) (i : Nat) (prefixes : Array String) (segment : String) (hi : i < tree.length)
    (h1 : ¬JSString.slice tree (↑i) (↑i + 1) = "{") (h2 : ¬JSString.slice tree (↑i) (↑i + 1) = ",")
    (h3 : ¬JSString.slice tree (↑i) (↑i + 1) = "}") :
    Pure.pathsFrom tree i prefixes segment =
      Pure.pathsFrom tree (i + 1) prefixes (segment ++ JSString.slice tree (↑i) (↑i + 1)) := by
  rw [Pure.pathsFrom]; simp [show ¬i ≥ tree.length by omega, h1, h2, h3]

/-! What `headsFrom` reports: every head starts an identifier at an item's place, each after the one before. -/

theorem headsFrom_end (code : String) (k : Nat) (h : ¬k < code.length) : Pure.headsFrom code k = #[] := by
  rw [Pure.headsFrom]; simp [show k ≥ code.length by omega]

/-- One step of `headsFrom` from `k`: it moves past `k` reporting nothing, or reports `k`, an identifier's start at an
item's place, and moves past it. -/
theorem headsFrom_step (code : String) (k : Nat) (h : k < code.length) :
    (∃ k', k < k' ∧ Pure.headsFrom code k = Pure.headsFrom code k') ∨
    (∃ k', k < k' ∧ Pure.headsFrom code k = #[k] ++ Pure.headsFrom code k' ∧
      Pure.isNameStart (JSString.slice code (↑k) (↑k + 1)) = true ∧ Pure.itemPlace code k = true) := by
  rw [Pure.headsFrom]
  simp only [show ¬k ≥ code.length by omega, ↓reduceIte]
  split_ifs <;> first
    | (refine Or.inl ⟨k + 1, ?_, rfl⟩; omega)
    | (refine Or.inl ⟨_, ?_, rfl⟩; omega)
    | (refine Or.inr ⟨_, ?_, rfl, ?_, ?_⟩ <;> (first | omega | simp_all))

theorem singleton_append_zero (x : Nat) (r : Array Nat) : (#[x] ++ r)[0]! = x := by
  rw [getElem!_pos (#[x] ++ r) 0 (by simp)]; simp

theorem singleton_append_succ (x : Nat) (r : Array Nat) (q : Nat) (h : q < r.size) : (#[x] ++ r)[q + 1]! = r[q]! := by
  rw [getElem!_pos (#[x] ++ r) (q + 1) (by simp; omega), getElem!_pos r q h]
  rw [Array.getElem_append_right (by simp)]
  simp

theorem headsFrom_sound (code : String) (n : Nat) : ∀ k, code.length - k ≤ n →
    ∀ p < (Pure.headsFrom code k).size, k ≤ (Pure.headsFrom code k)[p]! ∧ (Pure.headsFrom code k)[p]! < code.length ∧
      Pure.isNameStart (JSString.slice code (↑(Pure.headsFrom code k)[p]!) (↑(Pure.headsFrom code k)[p]! + 1)) = true ∧
      Pure.itemPlace code (Pure.headsFrom code k)[p]! = true := by
  induction n with
  | zero =>
    intro k hk p hp
    rw [headsFrom_end code k (by omega)] at hp; simp at hp
  | succ n ih =>
    intro k hk p hp
    by_cases hlt : k < code.length
    · rcases headsFrom_step code k hlt with ⟨k', hk', heq⟩ | ⟨k', hk', heq, hs, hp'⟩
      · rw [heq] at hp ⊢
        have := ih k' (by omega) p hp
        exact ⟨by omega, this.2⟩
      · rw [heq] at hp ⊢
        simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at hp
        rcases p with _ | q
        · rw [singleton_append_zero]; exact ⟨le_refl k, hlt, hs, hp'⟩
        · have hq : q < (Pure.headsFrom code k').size := by omega
          rw [singleton_append_succ k (Pure.headsFrom code k') q hq]
          have := ih k' (by omega) q hq
          exact ⟨by omega, this.2⟩
    · rw [headsFrom_end code k hlt] at hp; simp at hp

theorem headsFrom_sorted (code : String) (n : Nat) : ∀ k, code.length - k ≤ n →
    ∀ p, p + 1 < (Pure.headsFrom code k).size → (Pure.headsFrom code k)[p]! < (Pure.headsFrom code k)[p + 1]! := by
  induction n with
  | zero =>
    intro k hk p hp
    rw [headsFrom_end code k (by omega)] at hp; simp at hp
  | succ n ih =>
    intro k hk p hp
    by_cases hlt : k < code.length
    · rcases headsFrom_step code k hlt with ⟨k', hk', heq⟩ | ⟨k', hk', heq, hs, hp'⟩
      · rw [heq] at hp ⊢
        exact ih k' (by omega) p hp
      · rw [heq] at hp ⊢
        simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at hp
        rcases p with _ | q
        · have h1 := singleton_append_succ k (Pure.headsFrom code k') 0 (by omega)
          simp only [Nat.zero_add] at h1 ⊢
          rw [singleton_append_zero, h1]
          have := headsFrom_sound code n k' (by omega) 0 (by omega)
          exact Nat.lt_of_lt_of_le hk' this.1
        · rw [singleton_append_succ k _ q (by omega), singleton_append_succ k _ (q + 1) (by omega)]
          exact ih k' (by omega) q (by omega)
    · rw [headsFrom_end code k hlt] at hp; simp at hp

/-! A use tree's paths hold no brace and no comma. -/

/-- `s` holds no `{`, `}` or `,`. -/
def braceFree (s : String) : Prop := '{' ∉ s.toList ∧ '}' ∉ s.toList ∧ ',' ∉ s.toList

theorem indexOf_go_single (c : Char) : ∀ (chars : List Char) (idx : Nat),
    (JSString.indexOf.go chars [c] idx ≥ 0 ↔ c ∈ chars) := by
  intro chars
  induction chars with
  | nil => intro idx; simp [JSString.indexOf.go]
  | cons x xs ih =>
    intro idx
    simp only [JSString.indexOf.go]
    by_cases h : c = x
    · subst h; simp [List.isPrefixOf]
    · have hp : ([c] : List Char).isPrefixOf (x :: xs) = false := by simp [List.isPrefixOf, h]
      simp only [hp, Bool.false_eq_true, ↓reduceIte]
      rw [ih (idx + 1)]
      simp [h]

theorem indexOf_single (s : String) (c : Char) : JSString.indexOf s (String.singleton c) ≥ 0 ↔ c ∈ s.toList := by
  simp only [JSString.indexOf, String.toList_singleton]
  exact indexOf_go_single c s.toList 0

theorem holdsBraceOrComma_false (s : String) (h : braceFree s) : Pure.holdsBraceOrComma s = false := by
  rw [Pure.holdsBraceOrComma]
  have e1 : "{" = String.singleton '{' := by decide
  have e2 : "}" = String.singleton '}' := by decide
  have e3 : "," = String.singleton ',' := by decide
  rw [e1, e2, e3]
  have i1 := indexOf_single s '{'
  have i2 := indexOf_single s '}'
  have i3 := indexOf_single s ','
  obtain ⟨h1, h2, h3⟩ := h
  simp only [Bool.or_eq_false_iff, decide_eq_false_iff_not]
  rintro (hc | hc | hc)
  · exact h1 (i1.mp hc)
  · exact h2 (i2.mp hc)
  · exact h3 (i3.mp hc)

theorem braceFree_append (a b : String) : braceFree (a ++ b) ↔ braceFree a ∧ braceFree b := by
  simp only [braceFree, String.toList_append, List.mem_append]
  tauto

theorem braceFree_slice (s : String) (a b : Int) (h : braceFree s) : braceFree (JSString.slice s a b) := by
  simp only [braceFree, JSString.slice, String.toList_ofList]
  obtain ⟨h1, h2, h3⟩ := h
  exact ⟨fun hm => h1 (List.mem_of_mem_drop (List.mem_of_mem_take hm)),
    fun hm => h2 (List.mem_of_mem_drop (List.mem_of_mem_take hm)),
    fun hm => h3 (List.mem_of_mem_drop (List.mem_of_mem_take hm))⟩

theorem braceFree_wtc (s : String) (h : braceFree s) : braceFree (Pure.withoutTrailingColons s) := by
  rw [Pure.withoutTrailingColons]
  split
  · exact braceFree_slice _ _ _ h
  · exact h

theorem braceFree_empty : braceFree "" := by simp [braceFree, String.toList_empty]

theorem braceFree_colons : braceFree "::" := by unfold braceFree; decide

theorem singleton_of_short {l : List Char} {x : Char} (hl : l.length ≤ 1) (hx : x ∈ l) : l = [x] := by
  match l, hl, hx with
  | [y], _, hx => simp at hx; rw [hx]
  | _ :: _ :: _, hl, _ => simp at hl

theorem slice_one_short (s : String) (i : Nat) : (JSString.slice s (↑i) (↑i + 1)).toList.length ≤ 1 := by
  simp only [JSString.slice, String.toList_ofList, List.length_take]
  omega

/-- One character of a tree that is no brace and no comma holds none. -/
theorem braceFree_char (s : String) (i : Nat) (h1 : ¬JSString.slice s (↑i) (↑i + 1) = "{")
    (h2 : ¬JSString.slice s (↑i) (↑i + 1) = "}") (h3 : ¬JSString.slice s (↑i) (↑i + 1) = ",") :
    braceFree (JSString.slice s (↑i) (↑i + 1)) := by
  have hl := slice_one_short s i
  refine ⟨fun hm => h1 ?_, fun hm => h2 ?_, fun hm => h3 ?_⟩ <;>
    exact String.toList_injective (by rw [singleton_of_short hl hm]; decide)

/-- Every string of `a` holds no brace and no comma. -/
def allFree (a : Array String) : Prop := ∀ x ∈ a.toList, braceFree x

theorem top_free (prefixes : Array String) (hp : 1 ≤ prefixes.size) (h : allFree prefixes) :
    braceFree prefixes[prefixes.size - 1]! := by
  apply h
  rw [getElem!_pos prefixes (prefixes.size - 1) (by omega)]
  simp

theorem mem_extract_mem {a : Array String} {x : String} {k : Nat} (h : x ∈ (a.extract 0 k).toList) : x ∈ a.toList := by
  rw [Array.toList_extract] at h
  simp only [List.extract, List.drop_zero, Nat.sub_zero] at h
  exact List.mem_of_mem_take h

theorem named_free (prefixes : Array String) (segment : String) (ht : braceFree prefixes[prefixes.size - 1]!)
    (hseg : braceFree segment) :
    allFree (if segment = "" then #[] else #[if segment = "self" then Pure.withoutTrailingColons prefixes[prefixes.size - 1]!
      else prefixes[prefixes.size - 1]! ++ segment]) := by
  split
  · intro x hx; simp at hx
  · intro x hx
    simp only [List.mem_singleton, Array.toList] at hx
    try simp at hx
    subst hx
    split
    · exact braceFree_wtc _ ht
    · exact (braceFree_append _ _).mpr ⟨ht, hseg⟩

theorem end_free (tree : String) (i : Nat) (prefixes : Array String) (segment : String) (hi : ¬i < tree.length)
    (ht : braceFree prefixes[prefixes.size - 1]!) (hseg : braceFree segment) :
    allFree (Pure.pathsFrom tree i prefixes segment) := by
  rw [pathsFrom_end tree i prefixes segment hi]
  split
  · intro x hx; simp at hx
  · intro x hx; simp at hx; subst hx; exact (braceFree_append _ _).mpr ⟨ht, hseg⟩

/-- Every path the use tree reading yields holds no brace and no comma, given prefixes and a name that hold none. -/
theorem pathsFrom_free (tree : String) (n : Nat) : ∀ (i : Nat) (prefixes : Array String) (segment : String),
    tree.length - i ≤ n → 1 ≤ prefixes.size → allFree prefixes → braceFree segment →
    allFree (Pure.pathsFrom tree i prefixes segment) := by
  induction n with
  | zero =>
    intro i prefixes segment hn hp hpre hseg
    exact end_free tree i prefixes segment (by omega) (top_free prefixes hp hpre) hseg
  | succ n ih =>
    intro i prefixes segment hn hp hpre hseg
    have ht := top_free prefixes hp hpre
    by_cases hi : i < tree.length
    · have hn' : tree.length - (i + 1) ≤ n := by omega
      have hnamed := named_free prefixes segment ht hseg
      by_cases h1 : JSString.slice tree (↑i) (↑i + 1) = "{"
      · rw [pathsFrom_open tree i prefixes segment hi h1]
        refine ih _ _ _ hn' (by simp <;> omega) ?_ braceFree_empty
        intro x hx
        simp only [Array.toList_push, List.mem_append, List.mem_singleton] at hx
        rcases hx with hx | hx
        · exact hpre x hx
        · subst hx
          split
          · exact braceFree_empty
          · exact (braceFree_append _ _).mpr
              ⟨braceFree_wtc _ ((braceFree_append _ _).mpr ⟨ht, hseg⟩), braceFree_colons⟩
      · by_cases h2 : JSString.slice tree (↑i) (↑i + 1) = ","
        · rw [pathsFrom_comma tree i prefixes segment hi h2]
          intro x hx
          simp only [Array.toList_append, List.mem_append] at hx
          rcases hx with hx | hx
          · exact hnamed x hx
          · exact ih _ _ _ hn' hp hpre braceFree_empty x hx
        · by_cases h3 : JSString.slice tree (↑i) (↑i + 1) = "}"
          · by_cases hp1 : prefixes.size = 1
            · rw [pathsFrom_close_root tree i prefixes segment hi h3 hp1]
              exact hnamed
            · rw [pathsFrom_close tree i prefixes segment hi h3 hp1]
              intro x hx
              simp only [Array.toList_append, List.mem_append] at hx
              rcases hx with hx | hx
              · exact hnamed x hx
              · refine ih _ _ _ hn' (by simp <;> omega) ?_ braceFree_empty x hx
                intro y hy
                exact hpre y (mem_extract_mem hy)
          · rw [pathsFrom_char tree i prefixes segment hi h1 h2 h3]
            exact ih _ _ _ hn' hp hpre ((braceFree_append _ _).mpr ⟨hseg, braceFree_char tree i h1 h3 h2⟩)
    · exact end_free tree i prefixes segment hi ht hseg

/-- No path the use tree reading yields from the start holds a brace or a comma. -/
theorem brace_of_eq (tree : String) (a : Array String) (h : a = Pure.pathsFrom tree 0 #[""] "") :
    ∀ p < a.size, ¬Pure.holdsBraceOrComma a[p]! = true := by
  intro p hp
  have hfree := pathsFrom_free tree tree.length 0 #[""] "" (by omega) (by simp)
    (by intro x hx; simp at hx; subst hx; exact braceFree_empty) braceFree_empty
  subst h
  rw [holdsBraceOrComma_false _ (hfree _ (by rw [getElem!_pos _ p hp]; simp))]
  simp

end ExpandRules
