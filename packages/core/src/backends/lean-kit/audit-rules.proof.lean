import «audit-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isStandardAxiom by
  velvet_vcgen [isStandardAxiom] with finish [Pure.isStandardAxiom]

prove_correct isNativeAxiom by
  velvet_vcgen [isNativeAxiom] with finish [Pure.isNativeAxiom]

prove_correct isAllowedAxiom by
  velvet_vcgen [isAllowedAxiom] with finish [Pure.isAllowedAxiom]

prove_correct passesGate by
  velvet_vcgen [passesGate] with (expose_names; try finish)
  all_goals
    rw [Nat.forall_lt_succ_right]
    have hi : Pure.isAllowedAxiom axioms[i]! externAxioms = a :=
      Bool.eq_iff_iff.mpr (by rw [ensures_1]; simp [Pure.isAllowedAxiom])
    rw [hi]
    cases a <;> simp_all

prove_correct isUnmarked by
  velvet_vcgen [isUnmarked] with (expose_names; try finish)
  all_goals
    rw [Nat.forall_lt_succ_right]
    have hi : Pure.isStandardAxiom axioms[i]! = a :=
      Bool.eq_iff_iff.mpr (by rw [ensures_1]; simp [Pure.isStandardAxiom])
    rw [hi]
    cases a <;> simp_all

prove_correct isAuditKind by
  velvet_vcgen [isAuditKind] with finish [Pure.isAuditKind]

prove_correct fieldFits by
  velvet_vcgen [fieldFits] with finish [Pure.fieldFits]

prove_correct isAuditRecord by
  velvet_vcgen [isAuditRecord] with (expose_names; try finish)
  all_goals
    rw [Nat.forall_lt_succ_right]
    have hi : Pure.fieldFits keys[i]! shapes[i]! texts[i]! = a :=
      Bool.eq_iff_iff.mpr (by rw [ensures_1]; simp [Pure.fieldFits])
    rw [hi]
    cases a <;> simp_all

prove_correct isStatesPair by
  velvet_vcgen [isStatesPair] with finish [Pure.isStatesPair]

prove_correct statedTheorem by
  velvet_vcgen [statedTheorem] with finish [Pure.statedTheorem]

prove_correct auditLineKind by
  velvet_vcgen [auditLineKind] with (expose_names; try finish)
  all_goals
    have hp : Pure.isStatesPair pairKeys pairShapes pairTexts = a :=
      Bool.eq_iff_iff.mpr (by rw [ensures_1]; simp [Pure.isStatesPair])
    rw [hp]
    revert if_cond_2 if_cond_3
    cases a <;> cases stated <;> simp
