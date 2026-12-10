import «outline-rules.def»
import «outline-rules.spec»

set_option velvet.semantics.termination "total"

open OutlineRules

prove_correct inClass by
  velvet_vcgen [inClass] with finish

prove_correct classRun by
  velvet_vcgen [classRun] with finish

prove_correct runFrom by
  velvet_vcgen [runFrom] with (expose_names; try finish)
  all_goals first
    | (have hg : i < text.length ∧ Pure.inClass (JSString.slice text i (i + 1)) kind = true := by
         rw [← invariant_2]; exact h_loop
       have hs := classRun_step text i kind hg.1 hg.2
       omega)
    | (have h0 : (Pure.classRun text i kind).n = 0 :=
         classRun_stop text i kind (by rw [← invariant_2]; exact h_done_with)
       have hn : (Pure.classRun text start kind).n = i - start := by omega
       rcases hc : Pure.classRun text start kind with ⟨m⟩
       rw [hc] at hn
       simp only at hn
       simp [hn])

prove_correct referenceLength by
  velvet_vcgen [referenceLength] with finish

prove_correct referenceAt by
  velvet_vcgen [referenceAt] with (expose_names; try finish)
  all_goals (subst_vars; rw [Pure.referenceLength]; simp_all)
  rw [ite_eq_right (fun h => if_cond_2 h.1 h.2.1 h.2.2), ite_eq_right (fun h => if_cond_3 h.1 h.2)]

prove_correct namesWord by
  velvet_vcgen [namesWord] with finish

prove_correct namedCharacter by
  velvet_vcgen [namedCharacter] with finish

prove_correct referenceText by
  velvet_vcgen [referenceText] with finish

prove_correct decodedFrom by
  velvet_vcgen [decodedFrom] with finish

prove_correct decodeEntities by
  velvet_vcgen [decodeEntities] with (expose_names; try finish)
  · simp
  · rw [decodedFrom_end text i h_done_with, String.append_empty] at invariant_1
    exact invariant_1
  · subst_vars
    rw [← invariant_1, decodedFrom_reference text i h_loop if_cond, String.append_assoc]
  · subst_vars
    rw [← invariant_1, decodedFrom_character text i h_loop if_cond, String.append_assoc]

prove_correct quotedRun by
  velvet_vcgen [quotedRun] with finish

prove_correct quotedRunAt by
  velvet_vcgen [quotedRunAt] with (expose_names; try finish)
  all_goals (subst_vars; rw [Pure.quotedRun]; simp_all)

prove_correct noTag by
  velvet_vcgen [noTag] with finish

prove_correct attributesFrom by
  velvet_vcgen [attributesFrom] with finish

prove_correct tagOf by
  velvet_vcgen [tagOf] with finish

prove_correct tagRead by
  velvet_vcgen [tagRead] with finish

prove_correct readTag by
  velvet_vcgen [readTag] with (expose_names; try finish)
  all_goals subst_vars
  all_goals first
    | (rw [Pure.tagOf]; simp_all; done)
    | (intro _; rw [Pure.tagOf]; simp_all; done)
    | (have hend : line.length ≤ «at» := Nat.le_of_not_lt h_done_with
       rw [← invariant_2 if_cond_2, Pure.attributesFrom]
       simp only [hend, ↓reduceIte])
    | (have hnd : ¬ done = true := fun h => by have := invariant_3 h; omega
       intro _
       rw [← invariant_2 hnd]
       conv => rhs; rw [Pure.attributesFrom]
       simp_all [Pure.tagRead]; done)
    | (have hnd : ¬ done = true := fun h => by have := invariant_3 h; omega
       intro _
       rw [← invariant_2 hnd]
       conv => rhs; rw [Pure.attributesFrom]
       simp_all
       rw [ite_eq_right (by omega), ite_eq_right (by omega)])

prove_correct spotDecodeNamed by
  velvet_vcgen [spotDecodeNamed] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.decodedFrom, Pure.referenceLength, Pure.referenceText, Pure.namedCharacter, Pure.namesWord, Pure.classRun, JSString.slice])

prove_correct spotDecodeNoReference by
  velvet_vcgen [spotDecodeNoReference] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.decodedFrom, Pure.referenceLength, Pure.classRun, JSString.slice])

prove_correct spotTagNoValue by
  velvet_vcgen [spotTagNoValue] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.tagOf, Pure.attributesFrom, Pure.classRun, Pure.inClass, JSString.slice])

prove_correct spotTagQuotedValue by
  velvet_vcgen [spotTagQuotedValue] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.tagOf, Pure.attributesFrom, Pure.quotedRun, Pure.decodedFrom, Pure.referenceLength, Pure.referenceText, Pure.namedCharacter, Pure.namesWord, Pure.classRun, Pure.inClass, JSString.slice])

prove_correct spotTagSelfClosing by
  velvet_vcgen [spotTagSelfClosing] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.tagOf, Pure.attributesFrom, Pure.classRun, Pure.inClass, JSString.slice])

prove_correct spotTagUnclosedQuote by
  velvet_vcgen [spotTagUnclosedQuote] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.tagOf, Pure.attributesFrom, Pure.noTag, Pure.quotedRun, Pure.classRun, Pure.inClass, JSString.slice])

prove_correct spotTagAfterText by
  velvet_vcgen [spotTagAfterText] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.tagOf, Pure.noTag, Pure.classRun, Pure.inClass, JSString.slice])
