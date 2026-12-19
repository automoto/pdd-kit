import «flow-rules.def»
import «flow-rules.spec»

set_option velvet.semantics.termination "total"

open FlowRules

prove_correct tagWidth by
  velvet_vcgen [tagWidth] with finish [Pure.tagWidth]

prove_correct spineBand by
  velvet_vcgen [spineBand] with finish [Pure.spineBand]

prove_correct halfOf by
  velvet_vcgen [halfOf] with (expose_names; try finish)
  all_goals first | exact (halfOf_bounds len).1 | exact (halfOf_bounds len).2

prove_correct railColumn by
  velvet_vcgen [railColumn] with (expose_names; try finish)
  all_goals (cases ascii <;> simp [Pure.railColumn, Pure.tagWidth])

prove_correct freeColumn by
  velvet_vcgen [freeColumn] with (expose_names; try finish)
  all_goals (cases ascii <;> simp [Pure.freeColumn, Pure.railColumn, Pure.tagWidth] <;> omega)

prove_correct spineColumn by
  velvet_vcgen [spineColumn] with (expose_names; try finish)
  all_goals (unfold Pure.spineColumn; dsimp only; split_ifs <;> omega)

prove_correct boxLeft by
  velvet_vcgen [boxLeft] with (expose_names; try finish)
  all_goals (unfold Pure.boxLeft; split_ifs <;> omega)

prove_correct arrowLength by
  velvet_vcgen [arrowLength] with (expose_names; try finish)
  all_goals (unfold Pure.arrowLength; omega)

prove_correct jumpFill by
  velvet_vcgen [jumpFill] with (expose_names; try finish)
  all_goals (unfold Pure.jumpFill; omega)

prove_correct armColumn by
  velvet_vcgen [armColumn] with (expose_names; try finish)
  all_goals (unfold Pure.armColumn; dsimp only; split_ifs <;> omega)

prove_correct stopsBeside by
  velvet_vcgen [stopsBeside] with (expose_names; try finish)
  all_goals (unfold Pure.stopsBeside; simp)

prove_correct wideFits by
  velvet_vcgen [wideFits] with (expose_names; try finish)

prove_correct shapeIndex by
  velvet_vcgen [shapeIndex] with (expose_names; try finish)
  all_goals first
    | (intro j hj h1 h2 h3 h4
       cases found
       · simp only [Bool.false_eq_true, ite_false]
         have e : ((lengths.size : Int) - 1).toNat = j := by omega
         refine ⟨by omega, ?_, ?_⟩ <;> rw [e] <;> assumption
       · have h := invariant_4 rfl
         simp only [ite_true]
         refine ⟨by exact_mod_cast invariant_2, ?_, ?_⟩
         · simpa using h.2.1
         · simpa using h.2.2.1)
    | (cases found
       · left; simp
       · right
         have h4 := invariant_4 rfl
         simp only [ite_true]
         refine ⟨by exact_mod_cast invariant_2, ?_, ?_⟩
         · simpa using h4.2.1
         · simpa using h4.2.2.1)

prove_correct keptChars by
  velvet_vcgen [keptChars] with (expose_names; try finish)
  all_goals (unfold Pure.keptChars; split_ifs <;> omega)

prove_correct rowsBefore by
  velvet_vcgen [rowsBefore] with (expose_names; try finish)
  all_goals first
    | (intro h; subst h; exact rowsBefore_zero heights)
    | (intro h1 h2
       have h := rowsBefore_succ heights (n - 1) (by omega)
       rw [show n - 1 + 1 = n by omega] at h
       exact h)
    | (intro h hn; exact rowsBefore_ge heights h n hn)

prove_correct boxRow by
  velvet_vcgen [boxRow] with (expose_names; try finish)
  all_goals first
    | exact (rowsBefore_zero heights).symm
    | (rw [rowsBefore_succ heights k (by omega)]; omega)
    | (have hk : k = i := by omega
       subst hk
       rw [rowsBefore_succ heights k require_2]
       omega)

prove_correct spotLabelsClearLastRail by
  velvet_vcgen [spotLabelsClearLastRail] with (expose_names)
  all_goals first
    | (have h := ensures_1 2 (by decide)
       simp [Pure.railColumn, Pure.tagWidth] at h
       simp at ensures_2_1
       omega)
    | (simp [Pure.tagWidth] at ensures_3
       simp at ensures_2_1
       omega)

prove_correct spotFreeColumnAscii by
  velvet_vcgen [spotFreeColumnAscii] with (expose_names)
  all_goals (simp [Pure.tagWidth] at *; omega)

prove_correct spotHalfOfOdd by
  velvet_vcgen [spotHalfOfOdd] with (expose_names)
  all_goals (norm_num at *; omega)

prove_correct spotThirdBoxRow by
  velvet_vcgen [spotThirdBoxRow] with (expose_names)
  all_goals first
    | decide
    | (rw [ensures_3]; simp [Pure.rowsBefore])

prove_correct spotSecondBoxRow by
  velvet_vcgen [spotSecondBoxRow] with (expose_names)
  all_goals first
    | decide
    | (rw [ensures_3]; simp [Pure.rowsBefore])
