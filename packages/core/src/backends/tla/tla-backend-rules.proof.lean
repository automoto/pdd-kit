import «tla-backend-rules.def»
import «tla-backend-rules.spec»

set_option velvet.semantics.termination "total"

open TlaBackendRules

prove_correct isTlaName by
  velvet_vcgen [isTlaName] with finish [Pure.isTlaName]

prove_correct isOptionWord by
  velvet_vcgen [isOptionWord] with finish [Pure.isOptionWord]

prove_correct isOptionOrValue by
  velvet_vcgen [isOptionOrValue] with finish [Pure.isOptionOrValue]

prove_correct optionsFrom by
  velvet_vcgen [optionsFrom] with finish

prove_correct foldersFrom by
  velvet_vcgen [foldersFrom] with finish

prove_correct configFolder by
  velvet_vcgen [configFolder] with finish [Pure.configFolder, String.length_append, slash_length]

prove_correct configFileOf by
  velvet_vcgen [configFileOf] with finish [Pure.configFileOf]

prove_correct optionValue by
  velvet_vcgen [optionValue] with (expose_names)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Decidable.not_not] at h_loop)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Decidable.not_not] at h_done_with)
  all_goals first
    | omega
    | exact h_loop
    | exact h_done_with
    | simpa using h_loop
    | exact h_loop.1
    | (have := h_loop.1; omega)
    | (intro j hj; omega)
    | (intro j hj
       rcases Nat.lt_or_ge j k with h | h
       · exact invariant_2 j h
       · have hj : j = k := by omega
         subst hj; exact h_loop.2)
    | (simp only [true_iff]; exact ⟨k, if_cond, h_done_with (by omega), invariant_2⟩)
    | exact ⟨k, if_cond, h_done_with (by omega), invariant_2⟩
    | (intro k1 h1 h2 h3; rw [first_unique (h_done_with (by omega)) invariant_2 h2 h3])
    | (simp only [Bool.false_eq_true, false_iff]; exact none_given invariant_2 h_done_with if_cond)
    | (intro k1 h1 h2 h3; exact absurd ⟨k1, h1, h2, h3⟩ (none_given invariant_2 h_done_with if_cond))
    | (simp; done)

prove_correct specIndex by
  velvet_vcgen [specIndex] with (expose_names)
  all_goals (try simp only [Pure.isTlaName, Pure.isOptionOrValue] at *)
  all_goals (try simp at *)
  all_goals grind

prove_correct modelIndex by
  velvet_vcgen [modelIndex] with (expose_names)
  all_goals (try simp only [Pure.isOptionWord] at *)
  all_goals (try simp at *)
  all_goals grind

prove_correct tlcOptions by
  velvet_vcgen [tlcOptions] with (expose_names)
  all_goals first
    | omega
    | exact h_loop
    | exact invariant_2
    | simp only [show ({ toList := [] } : Array String) = #[] from rfl, Array.empty_append]
    | (rw [optionsFrom_end args name spec_1 k (by omega), Array.append_empty] at invariant_2; exact invariant_2)
    | (have ha : a = Pure.isOptionOrValue args name k := by
         rw [Bool.eq_iff_iff, ensures_1]; simp [Pure.isOptionOrValue]
       subst ha
       first
       | (have hk : ¬(Pure.isOptionOrValue args name k = true) ∧ args[k]! ≠ spec_1 := by simpa using if_cond
          rw [Array.push_eq_append, Array.append_assoc, ← optionsFrom_keep args name spec_1 k h_loop hk]; exact invariant_2)
       | (have hk : ¬(¬(Pure.isOptionOrValue args name k = true) ∧ args[k]! ≠ spec_1) := by simpa using if_cond
          rw [← optionsFrom_skip args name spec_1 k h_loop hk]; exact invariant_2))

prove_correct configFolders by
  velvet_vcgen [configFolders] with (expose_names)
  all_goals (try simp only [Array.contains_iff_mem] at *)
  all_goals (try simp only [Std.HashSet.contains_insert, Bool.and_eq_true, Bool.or_eq_true, beq_iff_eq, decide_eq_true_eq,
    Bool.not_eq_true', Bool.not_eq_true, ne_eq, not_and, Decidable.not_not, Bool.or_eq_false_iff] at if_cond)
  all_goals (try simp only [Std.HashSet.contains_insert, Bool.and_eq_true, Bool.or_eq_true, beq_iff_eq, decide_eq_true_eq,
    Bool.not_eq_true', Bool.not_eq_true, ne_eq, not_and, Decidable.not_not, Bool.or_eq_false_iff] at if_cond_1)
  all_goals first
    | omega
    | rfl
    | (intro f; simp; done)
    | (intro i j hij hj; simp at hj; done)
    | (intro f
       simp only [Std.HashSet.contains_insert, Array.mem_push, Bool.or_eq_true, beq_iff_eq]
       have hf := invariant_2 f
       grind)
    | (rw [← invariant_3, foldersFrom_step paths root legacyRoot k folders h_loop, ← ensures_1, ← ensures_1_1]
       congr 1
       have hseen : ∀ f, seen.contains f = true ↔ f ∈ folders := invariant_2
       unfold addFolder
       simp only [Array.contains_iff_mem, Array.mem_append, List.mem_toArray, List.mem_singleton, Array.push_eq_append]
       grind)
    | (intro f
       rw [folders_succ]
       have hf := invariant_4 f
       subst_vars
       simp only [Array.mem_push, Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.not_eq_true,
         Bool.not_and, Bool.or_eq_true, ne_eq, not_and, Decidable.not_not, Array.contains_iff_mem] at *
       grind)
    | grind
    | (intro hex
       have hk : k = paths.size := by omega
       subst hk
       rw [← invariant_3, foldersFrom_end paths root legacyRoot paths.size folders (by omega)]
       done)
    | (intro hex
       exfalso
       have hk : k = paths.size := by omega
       subst hk
       obtain ⟨m, hm, h⟩ := hex
       rcases h with h | h
       · have hmem := (invariant_4 (Pure.configFolder paths[m]! root)).mpr ⟨m, hm, h, Or.inl rfl⟩
         have := Array.size_pos_of_mem hmem
         omega
       · have hmem := (invariant_4 (Pure.configFolder paths[m]! legacyRoot)).mpr ⟨m, hm, h, Or.inr rfl⟩
         have := Array.size_pos_of_mem hmem
         omega)
    | (intro hnex
       exfalso
       have hk : k = paths.size := by omega
       subst hk
       have hmem : folders[0]! ∈ folders := by
         rw [getElem!_pos folders 0 (by omega)]
         exact Array.getElem_mem (by omega)
       obtain ⟨m, hm, hne, h⟩ := (invariant_4 _).mp hmem
       apply hnex
       rcases h with h | h
       · exact ⟨m, hm, Or.inl (h ▸ hne)⟩
       · exact ⟨m, hm, Or.inr (h ▸ hne)⟩)
    | (intro _
       have hk : k = paths.size := by omega
       subst hk
       first | exact invariant_4 | exact invariant_5)
    | (intro _; simp; done)

prove_correct spotFoldersOfUnitFiles by
  velvet_vcgen [spotFoldersOfUnitFiles] with (expose_names)
  all_goals (try simp (config := { decide := true }) [Pure.configFolder] at *)
  all_goals first
    | exact (ensures_2 _).mpr (by decide)
    | (intro h; have hk := (ensures_2 _).mp h; revert hk; decide)

prove_correct spotFoldersInOrder by
  velvet_vcgen [spotFoldersInOrder] with (expose_names)
  all_goals
    have h := ensures_1 ⟨1, by decide, Or.inl (by decide)⟩
    subst h
    simp (config := { decide := true }) [Pure.foldersFrom, Pure.configFolder]

prove_correct spotOwnFolders by
  velvet_vcgen [spotOwnFolders] with (expose_names)
  all_goals (try simp (config := { decide := true }) [Pure.configFolder] at *)
  all_goals first
    | exact ensures_4.1
    | exact ensures_4.2.1
    | exact ensures_4.2.2

prove_correct spotConfigValue by
  velvet_vcgen [spotConfigValue] with (expose_names)
  all_goals first
    | exact ensures_1.mpr ⟨1, by decide, by decide, by decide⟩
    | (have h := ensures_2 1 (by decide) (by decide) (by decide); simpa using h)

prove_correct spotFirstConfig by
  velvet_vcgen [spotFirstConfig] with (expose_names)
  all_goals first
    | exact ensures_1.mpr ⟨0, by decide, by decide, by decide⟩
    | (have h := ensures_2 0 (by decide) (by decide) (by decide); simpa using h)

prove_correct spotConfigLast by
  velvet_vcgen [spotConfigLast] with (expose_names)
  all_goals
    have hn : ¬a.«given» = true := by
      rw [ensures_1]
      rintro ⟨k, hk, h1, _⟩
      have hk0 : k = 0 := by simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at hk; omega
      subst hk0
      revert h1
      decide
  all_goals first
    | simpa using hn
    | exact ensures_3 (by simpa using hn)

prove_correct spotSpecAfterConfig by
  velvet_vcgen [spotSpecAfterConfig] with (expose_names)
  all_goals
    have hcases : a = 0 - 1 ∨ a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega
    rcases hcases with h | h | h | h | h <;> subst h <;>
      first
        | rfl
        | (simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega)
        | (exfalso; revert ensures_3; decide)
        | (exfalso; have h2 := ensures_4 2 (by decide) (by decide); revert h2; decide)

prove_correct spotNoSpec by
  velvet_vcgen [spotNoSpec] with (expose_names)
  all_goals
    have hcases : a = 0 - 1 ∨ a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega
    rcases hcases with h | h | h | h | h <;> subst h <;>
      first
        | rfl
        | (simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega)
        | (exfalso; revert ensures_3; decide)

prove_correct spotOptionsKept by
  velvet_vcgen [spotOptionsKept] with (expose_names)
  all_goals (try subst_vars)
  all_goals simp (config := { decide := true }) [Pure.optionsFrom, Pure.isOptionOrValue] at *

prove_correct spotSpecRepeated by
  velvet_vcgen [spotSpecRepeated] with (expose_names)
  all_goals (try subst_vars)
  all_goals simp (config := { decide := true }) [Pure.optionsFrom, Pure.isOptionOrValue] at *

prove_correct spotConfigBeside by
  velvet_vcgen [spotConfigBeside] with (expose_names)
  all_goals (simp (config := { decide := true }) [Pure.isTlaName] at *; rw [ensures_1]; decide)

prove_correct spotOtherPathKept by
  velvet_vcgen [spotOtherPathKept] with (expose_names)
  all_goals (simp (config := { decide := true }) [Pure.isTlaName] at *; first | exact ensures_2 | (rw [ensures_2]) | (rw [ensures_1]; decide))

prove_correct spotModelAfterOut by
  velvet_vcgen [spotModelAfterOut] with (expose_names)
  all_goals
    have hcases : a = 0 - 1 ∨ a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega
    rcases hcases with h | h | h | h | h <;> subst h <;>
      first
        | rfl
        | (simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega)
        | (exfalso; simp only [Pure.isOptionWord] at ensures_3; revert ensures_3; decide)
        | (exfalso; have h2 := ensures_4 2 (by decide) (by decide); simp only [Pure.isOptionWord] at h2; revert h2; decide)

prove_correct spotNoModel by
  velvet_vcgen [spotNoModel] with (expose_names)
  all_goals
    have hcases : a = 0 - 1 ∨ a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega
    rcases hcases with h | h | h | h | h <;> subst h <;>
      first
        | rfl
        | (simp only [List.size_toArray, List.length_cons, List.length_nil, zero_add, Nat.reduceAdd, Nat.cast_ofNat] at ensures_2; omega)
        | (exfalso; simp only [Pure.isOptionWord] at ensures_3; revert ensures_3; decide)
