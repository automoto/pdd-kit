import «fstar-lib-rules.test.types»
import LemmaScript

/-! What the SPOTs need from the rules' contracts, as the test module imports them: whether a module is among the ready
ones, or a file among the missing ones, read from each contract's clauses, so a SPOT's concrete case is decided. -/

namespace FstarLibSpots

/-- `marked` as a decidable proposition, so a concrete flag is decided. -/
theorem marked_eq (f : Array Bool) (x : Int) : marked f x = decide (0 ≤ x ∧ x < f.size ∧ f[x.toNat]! = true) := by
  rw [Bool.eq_iff_iff, marked_spec]; simp

/-- An element of a ready list, with what the contract says of it. -/
theorem ready_props (modules : Array String) (f t : Array Int) (d r : Array Bool) (x : Int)
    (h : (readyModules modules f t d r).contains x = true) :
    0 ≤ x ∧ x < modules.size ∧ ¬ marked d x = true ∧ ¬ marked r x = true ∧
      (∀ k : Nat, k < f.size → k < t.size → f[k]! = x → marked d t[k]! = true) := by
  obtain ⟨j, hj, hx⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp h)
  have hs := (readyModules_spec modules f t d r).1 j hj
  rw [getElem!_pos _ j hj, hx] at hs
  exact hs

/-- A module is ready when it is one, neither checked nor being checked, and each of its needs is checked. -/
theorem ready_mem (modules : Array String) (f t : Array Int) (d r : Array Bool) (m : Nat) (hm : m < modules.size)
    (hd : ¬ marked d (m : Int) = true) (hr : ¬ marked r (m : Int) = true)
    (hn : ∀ k : Nat, k < f.size → k < t.size → f[k]! = (m : Int) → marked d t[k]! = true) :
    (readyModules modules f t d r).contains (m : Int) = true :=
  (readyModules_spec modules f t d r).2.1 m hm hd hr hn

/-- A module with a need not checked isn't ready. -/
theorem not_ready_of_need (modules : Array String) (f t : Array Int) (d r : Array Bool) (x : Int) (k : Nat) (hf : k < f.size)
    (ht : k < t.size) (hk : f[k]! = x) (hn : ¬ marked d t[k]! = true) :
    ¬ (readyModules modules f t d r).contains x = true := fun h =>
  hn ((ready_props modules f t d r x h).2.2.2.2 k hf ht hk)

/-- A module checked, or being checked, isn't ready. -/
theorem not_ready_of_done (modules : Array String) (f t : Array Int) (d r : Array Bool) (x : Int) (hd : marked d x = true) :
    ¬ (readyModules modules f t d r).contains x = true := fun h =>
  (ready_props modules f t d r x h).2.2.1 hd

theorem not_ready_of_running (modules : Array String) (f t : Array Int) (d r : Array Bool) (x : Int) (hr : marked r x = true) :
    ¬ (readyModules modules f t d r).contains x = true := fun h =>
  (ready_props modules f t d r x h).2.2.2.1 hr

/-- Nothing is ready when no module can be: each is checked, being checked, or has a need not checked. -/
theorem ready_empty (modules : Array String) (f t : Array Int) (d r : Array Bool)
    (h : ∀ m : Nat, m < modules.size → marked d (m : Int) = true ∨ marked r (m : Int) = true ∨
      ∃ k : Nat, k < f.size ∧ k < t.size ∧ f[k]! = (m : Int) ∧ ¬ marked d t[k]! = true) :
    (readyModules modules f t d r).size = 0 := by
  by_contra hne
  have hpos : 0 < (readyModules modules f t d r).size := Nat.pos_of_ne_zero hne
  obtain ⟨h0, hlt, hd, hr, hn⟩ := (readyModules_spec modules f t d r).1 0 hpos
  have hm : (((readyModules modules f t d r)[0]!).toNat : Int) = (readyModules modules f t d r)[0]! := Int.toNat_of_nonneg h0
  rcases h ((readyModules modules f t d r)[0]!).toNat (by omega) with hc | hc | ⟨k, hf, ht, hk, hnk⟩
  · rw [hm] at hc; exact hd hc
  · rw [hm] at hc; exact hr hc
  · rw [hm] at hk; exact hnk (hn k hf ht hk)

/-- An ascending list's element at place j is at least its first element plus j. -/
theorem ascending_at (a : Array Int) (hasc : ∀ j : Nat, j + 1 < a.size → a[j]! < a[j + 1]!) (lo : Int)
    (h0 : 0 < a.size → lo ≤ a[0]!) : ∀ j : Nat, j < a.size → lo + j ≤ a[j]! := by
  intro j
  induction j with
  | zero => intro hj; simpa using h0 hj
  | succ n ih =>
    intro hj
    have := ih (by omega)
    have := hasc n hj
    push_cast; omega

/-- An element of an array, read at its place, is one the array contains. -/
theorem contains_at (a : Array Int) (j : Nat) (hj : j < a.size) : a.contains a[j]! = true := by
  rw [getElem!_pos a j hj]; exact Array.contains_iff_mem.mpr (Array.getElem_mem hj)

/-- A ready list holds each module once: when every module it may hold lies from `lo` to `hi`, it holds at most
`hi - lo + 1` of them. -/
theorem ready_size_le (modules : Array String) (f t : Array Int) (d r : Array Bool) (lo hi : Int) (hlh : lo ≤ hi)
    (hb : ∀ x : Int, (readyModules modules f t d r).contains x = true → lo ≤ x ∧ x ≤ hi) :
    ((readyModules modules f t d r).size : Int) ≤ hi - lo + 1 := by
  by_cases hz : (readyModules modules f t d r).size = 0
  · rw [hz]; omega
  · have hpos : 0 < (readyModules modules f t d r).size := Nat.pos_of_ne_zero hz
    have hasc := (readyModules_spec modules f t d r).2.2.1
    have hat := ascending_at _ hasc lo (fun h => (hb _ (contains_at _ 0 h)).1)
      ((readyModules modules f t d r).size - 1) (by omega)
    have hlast := (hb _ (contains_at _ _ (show (readyModules modules f t d r).size - 1 < _ by omega))).2
    have hc : (((readyModules modules f t d r).size - 1 : Nat) : Int) = ((readyModules modules f t d r).size : Int) - 1 := by
      omega
    omega

/-- A list that contains a value isn't empty. -/
theorem size_pos_of_contains (a : Array Int) (x : Int) (h : a.contains x = true) : 0 < a.size := by
  obtain ⟨j, hj, _⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp h)
  omega

/-- A file F* gave no rule for is among the missing ones. -/
theorem missing_mem (sources ruled : Array String) (k : Nat) (hk : k < sources.size)
    (hr : ¬ ruled.contains sources[k]! = true) : (missingSources sources ruled).contains sources[k]! = true :=
  (missingSources_spec sources ruled).2.1 k hk hr

/-- A file F* gave a rule for is never among them. -/
theorem missing_not_mem (sources ruled : Array String) (x : String) (hr : ruled.contains x = true) :
    ¬ (missingSources sources ruled).contains x = true := fun h => by
  obtain ⟨j, hj, hx⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp h)
  have hs := (missingSources_spec sources ruled).1 j hj
  rw [getElem!_pos _ j hj, hx] at hs
  exact hs.2 hr

/-- None is missing when F* gave every file a rule. -/
theorem missing_empty (sources ruled : Array String) (h : ∀ k : Nat, k < sources.size → ruled.contains sources[k]! = true) :
    (missingSources sources ruled).size = 0 := by
  by_contra hne
  have hpos : 0 < (missingSources sources ruled).size := Nat.pos_of_ne_zero hne
  obtain ⟨hs, hr⟩ := (missingSources_spec sources ruled).1 0 hpos
  obtain ⟨k, hk, hx⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp hs)
  have := h k hk
  rw [getElem!_pos _ k hk, hx] at this
  exact hr this

/-- Decides a concrete case: a flag read through `marked_eq` first when the case reads one. -/
macro "spot_decide" : tactic => `(tactic| first | (simp only [FstarLibSpots.marked_eq]; decide +kernel) | decide +kernel)

end FstarLibSpots
