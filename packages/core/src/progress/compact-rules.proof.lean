import «compact-rules.def»
import «compact-rules.spec»

set_option velvet.semantics.termination "total"

open CompactRules

prove_correct compactColumn by
  velvet_vcgen [compactColumn] with (expose_names; try finish)
  all_goals (simp [Pure.compactColumn])

prove_correct nameRoom by
  velvet_vcgen [nameRoom] with (expose_names; try finish)
  all_goals (unfold Pure.nameRoom; split_ifs <;> simp_all)

prove_correct namesFit by
  velvet_vcgen [namesFit] with (expose_names; try finish)
  all_goals (unfold Pure.namesFit; simp)

prove_correct pitchFor by
  velvet_vcgen [pitchFor] with (expose_names; try finish)
  all_goals (try simp only [natCast_eq] at *)
  all_goals first
    | omega
    | (have h := h_loop
       simp at h
       right
       intro ⟨h3, h4, h5⟩
       obtain ⟨p, rfl⟩ : ∃ p, pitch = p + 1 := ⟨pitch - 1, by omega⟩
       simp only [Nat.add_sub_cancel, Nat.cast_add, Nat.cast_one] at h h3 h4 h5
       rcases h with ⟨_, (h' | h') | h'⟩ <;> omega)

prove_correct lineFits by
  velvet_vcgen [lineFits] with (expose_names; try finish)
  all_goals (unfold Pure.lineFits; simp)

prove_correct lineMarkOf by
  velvet_vcgen [lineMarkOf] with (expose_names; try finish)
  all_goals (unfold Pure.lineMarkOf; split_ifs <;> first | rfl | decide | simp_all)

prove_correct lineGlyph by
  velvet_vcgen [lineGlyph] with (expose_names; try finish)
  all_goals (unfold Pure.lineGlyph; split_ifs <;> first | rfl | decide | simp_all)

prove_correct hookGlyph by
  velvet_vcgen [hookGlyph] with (expose_names; try finish)
  all_goals (unfold Pure.hookGlyph; split_ifs <;> first | rfl | decide | simp_all)

prove_correct isRunAt by
  velvet_vcgen [isRunAt] with (expose_names; try finish)
  all_goals (unfold Pure.isRunAt; simp)

prove_correct runStation by
  velvet_vcgen [runStation] with (expose_names; try finish)
  all_goals (try simp only [natCast_eq] at *)
  all_goals first
    | omega
    | (right; omega)
    | (intro _ hex
       have hj : j = statuses.size := by omega
       subst hj
       exact (invariant_6 hex).2)
    | (intro _
       refine ⟨by omega, by omega, by simpa using if_cond_1, fun m hm1 hm2 => by omega⟩)
    | (intro h
       exact absurd ⟨j, by omega, if_cond_1⟩ h)
    | (intro h
       exact invariant_7 (fun ⟨k, hk, hd⟩ => h ⟨k, by omega, hd⟩))
    | (intro hex
       obtain ⟨k, hk, hd⟩ := hex
       have hk' : k < j := by
         rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
         · exact h
         · subst h; exact absurd hd if_cond_1
       obtain ⟨h1, h2, h3, h4⟩ := invariant_6 ⟨k, hk', hd⟩
       refine ⟨by omega, h2, h3, fun m hm1 hm2 => ?_⟩
       rcases Nat.lt_succ_iff_lt_or_eq.mp hm2 with h | h
       · exact h4 m hm1 h
       · subst h; exact if_cond_1)

prove_correct stageOf by
  velvet_vcgen [stageOf] with (expose_names; try finish)
  all_goals (unfold Pure.stageOf; simp)

prove_correct stagesShown by
  velvet_vcgen [stagesShown] with (expose_names; try finish)
  all_goals (unfold Pure.stagesShown; split_ifs <;> simp_all <;> omega)

prove_correct textAt by
  velvet_vcgen [textAt] with finish

prove_correct rowAt by
  velvet_vcgen [rowAt] with finish

prove_correct hooksMeet by
  velvet_vcgen [hooksMeet] with finish

prove_correct rowClear by
  velvet_vcgen [rowClear] with (expose_names; try finish)
  all_goals (try rfl)
  all_goals (rw [rowClear_iff]; simp only [hooksMeet_iff])

set_option maxHeartbeats 1000000 in
prove_correct hookRows by
  velvet_vcgen [hookRows] with (expose_names)
  all_goals (try simp only [natCast_eq] at *)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_eq_eq_not, Bool.not_true] at *)
  all_goals first
    | omega
    | rfl
    | assumption
    | (simp; done)
    | (simp; omega)
    | (have hk : k = counts.size := by omega
       subst hk; assumption)
    | (have hk : k = counts.size := by omega
       subst hk
       intro b r hb hr
       obtain ⟨a, h1, -, -, h3, h4⟩ := invariant_6 b r hb hr
       exact ⟨a, h1, h3, h4⟩)
    | (intro i hi; omega)
    | (intro i hi
       rcases Nat.lt_succ_iff_lt_or_eq.mp hi with hi | hi
       · rw [append_get_lt (by omega)]; exact invariant_3 i hi
       · rw [hi, append_get_at (by omega)]
         constructor <;> intro h <;> first | omega | (exfalso; exact if_cond h) | (exact absurd h if_cond))
    | (intro i hi
       rcases Nat.lt_succ_iff_lt_or_eq.mp hi with hi | hi
       · rw [append_get_lt (by omega)]; exact invariant_4 i hi
       · rw [hi, append_get_at (by omega)]; omega)
    | (intro b r1 hb hr1
       rcases Nat.lt_succ_iff_lt_or_eq.mp hb with hb | hb
       · rw [append_get_lt (by omega)] at hr1
         obtain ⟨a3, ha, hak, hat, h1, h2⟩ := invariant_6 b r1 hb hr1
         exact ⟨a3, ha, by simp; omega, hat, by rw [append_get_lt (by omega)]; exact h1, h2⟩
       · rw [hb] at hr1 ⊢
         rw [append_get_at (by omega)] at hr1
         first
          | omega
          | (obtain ⟨a3, ha, -, -, h1, h2⟩ := invariant_10 r1 (by omega)
             exact ⟨a3, ha, by simp; omega, by omega, by rw [append_get_lt (by omega)]; exact h1, h2⟩))
    | (intro q hq
       rcases Nat.lt_succ_iff_lt_or_eq.mp hq with hq | hq
       · exact invariant_10 q hq
       · have hnc : ¬ Pure.rowClear rows texts row (↑k) pitch k = true := by
           rw [← invariant_9, h_loop_1.2]; simp
         rw [rowClear_iff] at hnc
         push_neg at hnc
         obtain ⟨a3, ha, h1, h2⟩ := hnc
         rw [rowAt_lt (by omega)] at h1
         rw [textAt_lt (by omega), hooksMeet_iff] at h2
         try simp only [natCast_eq] at h2
         exact ⟨a3, ha, by omega, by omega, by rw [h1, invariant_8, hq], h2⟩)
    | (intro a b h1 h2 h3 h4
       exact invariant_5 a b h1 (by omega) (by omega) (by omega) h3 h4)
    | (intro a2 b hab hb hak hat h0 heq
       rcases Nat.lt_succ_iff_lt_or_eq.mp hb with hb | hb
       · rw [append_get_lt (by omega)] at h0 heq
         rw [append_get_lt (by omega)] at heq
         exact invariant_5 a2 b hab hb (by omega) (by omega) h0 heq
       · rw [hb] at heq ⊢
         rw [append_get_lt (by omega)] at h0 heq
         rw [append_get_at (by omega)] at heq
         first
          | omega
          | (by_cases hc : clear = true
             · have hcl := (rowClear_iff rows texts row (↑k) pitch k).mp (invariant_9 ▸ hc) a2 (by omega)
               rw [rowAt_lt (by omega), textAt_lt (by omega), hooksMeet_iff] at hcl
               try simp only [natCast_eq] at hcl
               by_contra hne
               exact hcl ⟨heq, by omega⟩
             · have hcf : clear = false := by simpa using hc
               have hnr : ¬ r < k := fun h => h_done_with ⟨h, hcf⟩
               have := (invariant_4 a2 (by omega)).2
               omega))

prove_correct hookRowCount by
  velvet_vcgen [hookRowCount] with (expose_names; try finish)

prove_correct panelDrawing by
  velvet_vcgen [panelDrawing] with (expose_names; try finish)
  all_goals (unfold Pure.panelDrawing; simp)
