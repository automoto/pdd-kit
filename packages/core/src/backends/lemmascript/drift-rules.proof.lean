import «drift-rules.def»

set_option velvet.semantics.termination "total"

namespace DriftRulesProof

theorem push_getElem!_lt {α : Type} [Inhabited α] (a : Array α) (x : α) {k : Nat} (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_getElem!_size {α : Type} [Inhabited α] (a : Array α) (x : α) :
    (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

theorem keptFrom_skip {text : String} {n : Nat} (h : n < text.length)
    (ht : Pure.isTrimmed (JSString.slice text n (n + 1)) = true) : Pure.keptFrom text n = Pure.keptFrom text (n + 1) := by
  rw [Pure.keptFrom]
  simp [h, ht]

theorem keptFrom_stop {text : String} {n : Nat}
    (h : ¬(n < text.length ∧ Pure.isTrimmed (JSString.slice text n (n + 1)) = true)) : Pure.keptFrom text n = n := by
  rw [Pure.keptFrom]
  simp only [h, ite_false]

theorem keptTo_skip {text : String} {n : Nat} (h : n > 0)
    (ht : Pure.isTrimmed (JSString.slice text (n - 1) n) = true) : Pure.keptTo text n = Pure.keptTo text (n - 1) := by
  rw [Pure.keptTo]
  simp [h, ht]

theorem keptTo_stop {text : String} {n : Nat}
    (h : ¬(n > 0 ∧ Pure.isTrimmed (JSString.slice text (n - 1) n) = true)) : Pure.keptTo text n = n := by
  rw [Pure.keptTo]
  simp only [h, ite_false]

theorem markedFrom_step {lines : Array String} {m : String} {n : Nat} (h : n < lines.size) :
    Pure.markedFrom lines m n =
      (if Pure.isMarked lines[n]! m = true then #[Pure.markedText lines[n]! m] else #[]) ++ Pure.markedFrom lines m (n + 1) := by
  rw [Pure.markedFrom]
  simp only [h, ite_true]

theorem markedFrom_stop {lines : Array String} {m : String} {n : Nat} (h : ¬n < lines.size) :
    Pure.markedFrom lines m n = #[] := by
  rw [Pure.markedFrom]
  simp only [h, ite_false]

theorem driftedFrom_step {files : Array GeneratedFile} {n : Nat} (h : n < files.size) :
    Pure.driftedFrom files n =
      (if Pure.drifts files[n]! = true then #[files[n]!.name] else #[]) ++ Pure.driftedFrom files (n + 1) := by
  rw [Pure.driftedFrom]
  simp only [h, ite_true]

theorem driftedFrom_stop {files : Array GeneratedFile} {n : Nat} (h : ¬n < files.size) :
    Pure.driftedFrom files n = #[] := by
  rw [Pure.driftedFrom]
  simp only [h, ite_false]

/-- Evaluates trim and the marker rule on concrete text: each step of `keptFrom` and `keptTo` is decided on the character it reads. -/
macro "trim_eval" : tactic => `(tactic| simp (config := { decide := true }) only [Pure.isMarked, Pure.markedText, Pure.beginsWith,
  Pure.trimmed, keptFrom_skip, keptFrom_stop, keptTo_skip, keptTo_stop])

/-- Evaluates markedFrom and driftedFrom on concrete lists, step by step, with trim and the marker rule on each line. -/
macro "list_eval" : tactic => `(tactic| simp (config := { decide := true }) [markedFrom_step, markedFrom_stop, driftedFrom_step,
  driftedFrom_stop, Pure.drifts, Pure.isMarked, Pure.markedText, Pure.beginsWith, Pure.trimmed, keptFrom_skip, keptFrom_stop,
  keptTo_skip, keptTo_stop])

end DriftRulesProof

open DriftRulesProof

prove_correct isTrimmed by
  velvet_vcgen [isTrimmed]

prove_correct keptFrom by
  velvet_vcgen [keptFrom]

prove_correct keptTo by
  velvet_vcgen [keptTo]

prove_correct trimmed by
  velvet_vcgen [trimmed]

prove_correct trimText by
  velvet_vcgen [trimText, isTrimmed] with (expose_names; try finish)
  -- A character trim removes at the start moves where the kept text starts, and one at the end where it ends, without
  -- changing either; when the loops stop, they stand where keptFrom and keptTo say the kept text starts and ends.
  all_goals first
    | (obtain ⟨hlt, ht⟩ := invariant_3.mp h_loop
       rw [← keptFrom_skip hlt ht]
       exact invariant_2)
    | (have hd : drop = true := by simp only [Bool.and_eq_true] at h_loop; exact h_loop.1
       obtain ⟨hpos, ht⟩ := invariant_6.mp hd
       rw [← keptTo_skip hpos ht]
       exact invariant_5)
    | (have hs := keptFrom_stop (fun h => h_done_with (invariant_3.mpr h))
       have hstop : ¬(0 < «end» ∧ Pure.isTrimmed (JSString.slice text (↑«end» - 1) ↑«end») = true) :=
         fun h => h_done_with_1 (by simp [invariant_6.mpr h, h.1])
       have he := keptTo_stop hstop
       unfold Pure.trimmed
       rw [← invariant_2, ← invariant_5, hs, he])

prove_correct beginsWith by
  velvet_vcgen [beginsWith]

prove_correct isMarked by
  velvet_vcgen [isMarked]

prove_correct markedText by
  velvet_vcgen [markedText]

prove_correct markedFrom by
  velvet_vcgen [markedFrom]

set_option linter.unusedTactic false in
prove_correct markedTexts by
  velvet_vcgen [markedTexts, beginsWith] with (expose_names)
  -- The list so far, then what the lines from i on say, is what all the lines say: a marked line moves its text from the
  -- second part to the first, a line that isn't marked adds nothing, and past the last line the second part is empty.
  all_goals first
    | omega
    | exact invariant_2
    | exact h_loop
    | (have hm : Pure.isMarked lines[i]! marker = true := by unfold Pure.isMarked; rw [← ensures_1]; exact if_cond
       have ht : a_1 = Pure.markedText lines[i]! marker := by unfold Pure.markedText; rw [← ensures_1]; exact ensures_1_1
       rw [ht, ← invariant_2, markedFrom_step h_loop, Array.push_eq_append, Array.append_assoc]
       simp only [hm, ↓reduceIte])
    | (have hm : ¬Pure.isMarked lines[i]! marker = true := by unfold Pure.isMarked; rw [← ensures_1]; exact if_cond
       rw [← invariant_2, markedFrom_step h_loop]
       simp only [hm, Bool.false_eq_true, ↓reduceIte, Array.empty_append])
    | (rw [← invariant_2, markedFrom_stop h_done_with, Array.append_empty])
    | (simp; done)

prove_correct reasonOf by
  velvet_vcgen [reasonOf] with (expose_names; try finish [Pure.reasonOf])

prove_correct drifts by
  velvet_vcgen [drifts]

prove_correct driftedFrom by
  velvet_vcgen [driftedFrom]

set_option linter.unusedTactic false in
prove_correct driftedNames by
  velvet_vcgen [driftedNames, drifts] with (expose_names)
  -- The names so far, then those of the files from i on that drift, are those of all the files that drift.
  all_goals first
    | omega
    | exact invariant_2
    | exact h_loop
    | (rw [← invariant_2, driftedFrom_step h_loop, Array.push_eq_append, Array.append_assoc]
       simp only [if_cond, ↓reduceIte])
    | (rw [← invariant_2, driftedFrom_step h_loop]
       simp only [if_cond, Bool.false_eq_true, ↓reduceIte, Array.empty_append])
    | (rw [← invariant_2, driftedFrom_stop h_done_with, Array.append_empty])
    | (simp; done)

set_option maxRecDepth 20000 in
prove_correct spotTrimmedCharacters by
  velvet_vcgen [spotTrimmedCharacters] with (expose_names)
  rw [ensures_1]
  trim_eval

prove_correct spotKeptCharacters by
  velvet_vcgen [spotKeptCharacters] with (expose_names)
  rw [ensures_1]
  trim_eval

prove_correct spotTrimmedLine by
  velvet_vcgen [spotTrimmedLine] with (expose_names)
  rw [ensures_1]
  trim_eval

prove_correct spotTrimmedBlank by
  velvet_vcgen [spotTrimmedBlank] with (expose_names)
  rw [ensures_1]
  trim_eval

prove_correct spotWarningsReported by
  velvet_vcgen [spotWarningsReported] with (expose_names)
  all_goals (rw [ensures_1]; list_eval)

prove_correct spotWarningsInOrder by
  velvet_vcgen [spotWarningsInOrder] with (expose_names)
  all_goals (rw [ensures_1]; list_eval)

prove_correct spotNotWarnings by
  velvet_vcgen [spotNotWarnings] with (expose_names)
  all_goals (rw [ensures_1]; list_eval)

prove_correct spotEmptyWarning by
  velvet_vcgen [spotEmptyWarning] with (expose_names)
  all_goals (rw [ensures_1]; list_eval)

prove_correct spotErrorsJoined by
  velvet_vcgen [spotErrorsJoined]
  decide

prove_correct spotOneError by
  velvet_vcgen [spotOneError]
  decide

prove_correct spotReasonFallback by
  velvet_vcgen [spotReasonFallback]
  decide

prove_correct spotDrifted by
  velvet_vcgen [spotDrifted] with (expose_names)
  all_goals (rw [ensures_1]; list_eval)

prove_correct spotNotDrifted by
  velvet_vcgen [spotNotDrifted] with (expose_names)
  all_goals (rw [ensures_1]; list_eval)
