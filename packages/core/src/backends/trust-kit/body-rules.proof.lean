import «body-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isModuleChar by
  velvet_vcgen [isModuleChar] with finish [Pure.isModuleChar]

prove_correct isLineEnd by
  velvet_vcgen [isLineEnd] with finish

prove_correct isNameStart by
  velvet_vcgen [isNameStart] with finish

prove_correct isNameChar by
  velvet_vcgen [isNameChar] with finish [Pure.isNameChar]

prove_correct runStart by
  velvet_vcgen [runStart] with finish

prove_correct noLineEndFrom by
  velvet_vcgen [noLineEndFrom] with finish

prove_correct nameCharsFrom by
  velvet_vcgen [nameCharsFrom] with finish

prove_correct moduleAt by
  velvet_vcgen [moduleAt] with finish

prove_correct namedImport by
  velvet_vcgen [namedImport] with finish

prove_correct namespaceImport by
  velvet_vcgen [namespaceImport] with finish

prove_correct gateExport by
  velvet_vcgen [gateExport] with finish

/-! readBodyLine's loops: where the module's name starts, and the readers of the names. -/

theorem runStart_stop (line : String) (e : Nat)
    (h : ¬ (0 < e ∧ Pure.isModuleChar (JSString.slice line (↑e - 1) ↑e) = true)) : Pure.runStart line e = e := by
  rw [Pure.runStart]; simp_all

theorem runStart_step (line : String) (e : Nat) (h0 : 0 < e)
    (h : Pure.isModuleChar (JSString.slice line (↑e - 1) ↑e) = true) : Pure.runStart line e = Pure.runStart line (e - 1) := by
  rw [Pure.runStart]; simp_all

theorem nle_stop (t : String) (i : Nat) (h : ¬ i < t.length) : Pure.noLineEndFrom t i = true := by
  rw [Pure.noLineEndFrom]; simp [show i ≥ t.length by omega]

theorem nle_step (t : String) (i : Nat) (h : i < t.length) :
    Pure.noLineEndFrom t i = (!Pure.isLineEnd (JSString.slice t (↑i) (↑i + 1)) && Pure.noLineEndFrom t (i + 1)) := by
  rw [Pure.noLineEndFrom]; by_cases hl : Pure.isLineEnd (JSString.slice t (↑i) (↑i + 1)) = true <;> simp [show ¬ i ≥ t.length by omega, hl]

theorem ncf_stop (t : String) (i : Nat) (h : ¬ i < t.length) : Pure.nameCharsFrom t i = true := by
  rw [Pure.nameCharsFrom]; simp [show i ≥ t.length by omega]

theorem ncf_step (t : String) (i : Nat) (h : i < t.length) :
    Pure.nameCharsFrom t i = (Pure.isNameChar (JSString.slice t (↑i) (↑i + 1)) && Pure.nameCharsFrom t (i + 1)) := by
  rw [Pure.nameCharsFrom]; by_cases hl : Pure.isNameChar (JSString.slice t (↑i) (↑i + 1)) = true <;> simp [show ¬ i ≥ t.length by omega, hl]

theorem nle_stop' (t : String) (i : Nat) (h : t.length ≤ i) : Pure.noLineEndFrom t i = true := nle_stop t i (by omega)

theorem ncf_stop' (t : String) (i : Nat) (h : t.length ≤ i) : Pure.nameCharsFrom t i = true := ncf_stop t i (by omega)

set_option maxHeartbeats 2000000 in
prove_correct readBodyLine by
  velvet_vcgen [readBodyLine] with (expose_names; try finish)
  all_goals try (simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond; rcases if_cond with h | h <;> subst h <;> decide +kernel)
  -- A line feed or the like among the names: the reader goes on past a character that ends no line, and stops at one.
  all_goals try (intro ha
                 have hl := h_loop; simp only [Bool.and_eq_true, decide_eq_true_eq] at hl
                 rw [← invariant_5 hl.2, nle_step _ _ hl.1]
                 simp_all)
  -- A character that can't go on a name: the same for the namespace's name.
  all_goals try (intro ha
                 have hl := h_loop; simp only [Bool.and_eq_true, decide_eq_true_eq] at hl
                 rw [← invariant_8 hl.2, ncf_step _ _ hl.1]
                 simp_all [Pure.isNameChar])
  -- The walk back over the module's name.
  all_goals try (rw [← invariant_3]
                 have hm := invariant_2.mp h_loop
                 exact (runStart_step line «at» hm.1 hm.2).symm)
  all_goals try (simp_all [Pure.isModuleChar]; done)
  -- A line that doesn't end with ";: no import.
  all_goals try (have hn : ¬ (2 ≤ line.length ∧ JSString.slice line (↑line.length - 2) ↑line.length = "\";") := by
                   rintro ⟨h1, h2⟩
                   simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_1
                   rcases if_cond_1 with h | h
                   · omega
                   · exact h h2
                 have hA : Pure.namedImport line = false := by
                   rw [Bool.eq_false_iff]; intro h; unfold Pure.namedImport at h
                   simp only [decide_eq_true_eq] at h; exact hn ⟨h.1, h.2.1⟩
                 have hB : Pure.namespaceImport line = false := by
                   rw [Bool.eq_false_iff]; intro h; unfold Pure.namespaceImport at h
                   simp only [decide_eq_true_eq] at h; exact hn ⟨h.1, h.2.1⟩
                 have hC : Pure.gateExport line = false := by
                   unfold Pure.gateExport; simp_all
                 simp [hA, hB, hC])
  -- Every other path: the module's name starts where the walk back stopped.
  all_goals try (have h2 : 2 ≤ line.length := by simp_all; omega
                 have hm : Pure.moduleAt line = ↑«at» := by
                   rw [Pure.moduleAt, ite_eq_left_of_eq_true _ _ (eq_true h2), ← invariant_3]
                   exact runStart_stop line «at» (by rw [← invariant_2]; simp_all)
                 have hlt : (↑«at» : Int) < ↑line.length - 2 := by omega
                 simp only [Pure.namedImport, Pure.namespaceImport, Pure.gateExport, hm]
                 simp_all [nle_stop', ncf_stop']
                 try omega
                 -- Neither import's shape: code.
                 try (split_ifs with hA hB
                      · exact absurd hA.2.2.1 (if_cond_4 hA.1 hA.2.1)
                      · exact absurd hB.2.2.1 (if_cond_6 hB.1 hB.2.1)
                      · rfl))
  -- The walk back found no module name: no import.
  all_goals try (have h2 : 2 ≤ line.length := by simp_all; omega
                 have hm : Pure.moduleAt line = ↑«at» := by
                   rw [Pure.moduleAt, ite_eq_left_of_eq_true _ _ (eq_true h2), ← invariant_3]
                   exact runStart_stop line «at» (by rw [← invariant_2]; simp_all)
                 have hge : ¬ (↑«at» : Int) < ↑line.length - 2 := by omega
                 simp only [Pure.namedImport, Pure.namespaceImport, Pure.gateExport, hm]
                 simp_all)

/-! The spots: readBodyLine's contract read on each line, its kind and, for an import, its names and module. -/

prove_correct spotNamed by
  velvet_vcgen [spotNamed] with (expose_names; try finish)
  case ensures_1 => rw [ensures_1]; decide +kernel
  case ensures_2 =>
    have hk : a.kind = 1 := by rw [ensures_1]; decide +kernel
    rw [(ensures_2 hk).2.2.1]; decide +kernel
  case ensures_3 =>
    have hk : a.kind = 1 := by rw [ensures_1]; decide +kernel
    rw [(ensures_2 hk).2.2.2]; decide +kernel

prove_correct spotNamespace by
  velvet_vcgen [spotNamespace] with (expose_names; try finish)
  case ensures_1 => rw [ensures_1]; decide +kernel
  case ensures_2 =>
    have hk : a.kind = 2 := by rw [ensures_1]; decide +kernel
    rw [(ensures_3 hk).2.2.1]; decide +kernel
  case ensures_3 =>
    have hk : a.kind = 2 := by rw [ensures_1]; decide +kernel
    rw [(ensures_3 hk).2.2.2]; decide +kernel

prove_correct spotModulePath by
  velvet_vcgen [spotModulePath] with (expose_names; try finish)
  case ensures_1 => rw [ensures_1]; decide +kernel
  case ensures_2 =>
    have hk : a.kind = 1 := by rw [ensures_1]; decide +kernel
    rw [(ensures_2 hk).2.2.1]; decide +kernel
  case ensures_3 =>
    have hk : a.kind = 1 := by rw [ensures_1]; decide +kernel
    rw [(ensures_2 hk).2.2.2]; decide +kernel

prove_correct spotExport by
  velvet_vcgen [spotExport] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotCode by
  velvet_vcgen [spotCode] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotOtherModule by
  velvet_vcgen [spotOtherModule] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotUpperModule by
  velvet_vcgen [spotUpperModule] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotAfterEnd by
  velvet_vcgen [spotAfterEnd] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotDigitName by
  velvet_vcgen [spotDigitName] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotOtherExport by
  velvet_vcgen [spotOtherExport] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel
