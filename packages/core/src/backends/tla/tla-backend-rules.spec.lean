import «tla-backend-rules.types»

/-!
Lemmas for the proofs of `tla-backend-rules.ts`: one step of `Pure.optionsFrom`, which the loop in `tlcOptions` follows.
-/

namespace TlaBackendRules

theorem slash_length : ("/" : String).length = 1 := by decide

theorem optionsFrom_keep (args : Array String) (name spec : String) (k : Nat) (hk : k < args.size)
    (h : (¬(Pure.isOptionOrValue args name k = true) ∧ args[k]! ≠ spec)) :
    Pure.optionsFrom args name spec k = #[args[k]!] ++ Pure.optionsFrom args name spec (k + 1) := by
  conv_lhs => rw [Pure.optionsFrom]
  simp [show ¬ (k ≥ args.size) by omega, h]

theorem optionsFrom_skip (args : Array String) (name spec : String) (k : Nat) (hk : k < args.size)
    (h : ¬(¬(Pure.isOptionOrValue args name k = true) ∧ args[k]! ≠ spec)) :
    Pure.optionsFrom args name spec k = Pure.optionsFrom args name spec (k + 1) := by
  conv_lhs => rw [Pure.optionsFrom]
  simp only [show ¬ (k ≥ args.size) by omega, ite_false]
  simp only [Bool.not_eq_true] at h
  simp [h]

theorem optionsFrom_end (args : Array String) (name spec : String) (k : Nat) (hk : args.size ≤ k) :
    Pure.optionsFrom args name spec k = #[] := by
  rw [Pure.optionsFrom]
  simp [show k ≥ args.size by omega]

/-- Two first places of `name` in `args` are one place. -/
theorem first_unique {args : Array String} {name : String} {a b : Nat}
    (ha : args[a]! = name) (hfa : ∀ j < a, ¬args[j]! = name) (hb : args[b]! = name) (hfb : ∀ j < b, ¬args[j]! = name) :
    a = b := by
  rcases Nat.lt_trichotomy a b with h | h | h
  · exact absurd ha (hfb a h)
  · exact h
  · exact absurd hb (hfa b h)

/-- When the search for `name` stops at `k` with no argument after it, no first `name` has an argument after it. -/
theorem none_given {args : Array String} {name : String} {k : Nat} (hinv : ∀ j < k, ¬args[j]! = name)
    (hdone : k < args.size → args[k]! = name) (hnot : ¬k + 1 < args.size) :
    ¬∃ k1, k1 + 1 < args.size ∧ args[k1]! = name ∧ ∀ j < k1, ¬args[j]! = name := by
  rintro ⟨k1, h1, h2, h3⟩
  rcases Nat.lt_trichotomy k1 k with h | h | h
  · exact hinv k1 h h2
  · omega
  · exact h3 k h (hdone (by omega))

/-- The folders the paths up to `k + 1` name: those up to `k`, then the two the path at `k` names. -/
theorem folders_succ (paths : Array String) (root legacyRoot : String) (k : Nat) (f : String) :
    (∃ m < k + 1, ¬f = "" ∧ (f = Pure.configFolder paths[m]! root ∨ f = Pure.configFolder paths[m]! legacyRoot)) ↔
      ((∃ m < k, ¬f = "" ∧ (f = Pure.configFolder paths[m]! root ∨ f = Pure.configFolder paths[m]! legacyRoot)) ∨
          (¬f = "" ∧ f = Pure.configFolder paths[k]! root)) ∨
        (¬f = "" ∧ f = Pure.configFolder paths[k]! legacyRoot) := by
  constructor
  · rintro ⟨m, hm, hne, h⟩
    rcases Nat.lt_or_ge m k with h' | h'
    · exact Or.inl (Or.inl ⟨m, h', hne, h⟩)
    · have hmk : m = k := by omega
      subst hmk
      rcases h with h | h
      · exact Or.inl (Or.inr ⟨hne, h⟩)
      · exact Or.inr ⟨hne, h⟩
  · rintro ((⟨m, hm, hne, h⟩ | ⟨hne, h⟩) | ⟨hne, h⟩)
    · exact ⟨m, by omega, hne, h⟩
    · exact ⟨k, by omega, hne, Or.inl h⟩
    · exact ⟨k, by omega, hne, Or.inr h⟩

/-- One step of `Pure.foldersFrom`: a folder joins the list when it isn't empty and the list doesn't hold it yet. -/
def addFolder (acc : Array String) (x : String) : Array String :=
  if x ≠ "" ∧ ¬(acc.contains x) then acc ++ #[x] else acc

theorem foldersFrom_step (paths : Array String) (root legacyRoot : String) (k : Nat) (acc : Array String)
    (hk : k < paths.size) :
    Pure.foldersFrom paths root legacyRoot k acc =
      Pure.foldersFrom paths root legacyRoot (k + 1)
        (addFolder (addFolder acc (Pure.configFolder paths[k]! root)) (Pure.configFolder paths[k]! legacyRoot)) := by
  conv_lhs => rw [Pure.foldersFrom]
  simp only [show ¬ (k ≥ paths.size) by omega, ite_false, addFolder]
  rfl

theorem foldersFrom_end (paths : Array String) (root legacyRoot : String) (k : Nat) (acc : Array String)
    (hk : paths.size ≤ k) : Pure.foldersFrom paths root legacyRoot k acc = acc := by
  rw [Pure.foldersFrom]
  simp [show k ≥ paths.size by omega]

theorem addFolder_add (acc : Array String) (x : String) (h : x ≠ "") (h' : x ∉ acc) : addFolder acc x = acc.push x := by
  have hc : ¬(acc.contains x = true) := by rw [Array.contains_iff_mem]; exact h'
  unfold addFolder
  rw [if_pos ⟨h, hc⟩, Array.push_eq_append]

theorem addFolder_keep (acc : Array String) (x : String) (h : x = "" ∨ x ∈ acc) : addFolder acc x = acc := by
  unfold addFolder
  rcases h with h | h
  · simp [h]
  · have hc : acc.contains x = true := by rw [Array.contains_iff_mem]; exact h
    rw [if_neg (fun hx => hx.2 hc)]

end TlaBackendRules
