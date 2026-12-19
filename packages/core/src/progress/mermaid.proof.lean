import «mermaid.def»
import «mermaid.spec»

set_option velvet.semantics.termination "total"

prove_correct isLabelSpace by
  velvet_vcgen [isLabelSpace] with finish

prove_correct isLabelSyntax by
  velvet_vcgen [isLabelSyntax] with finish

prove_correct labelFrom by
  velvet_vcgen [labelFrom] with finish

open Mermaid in
prove_correct mermaidLabel by
  velvet_vcgen [mermaidLabel] with (expose_names)
  all_goals first
    | omega
    | (simp; done)
    | (have hd : out = Pure.labelFrom text 0 false false := by
         rw [labelFrom_end text i started pending (by omega), String.append_empty] at invariant_2; exact invariant_2
       first
         | exact hd
         | (intro k hk; rw [hd] at hk ⊢; simpa using clean_slices (labelFrom_clean text 0 false false) k hk))
    | (by_cases hb : Pure.isLabelSpace (JSString.slice text i (i + 1)) = true ∨ Pure.isLabelSyntax (JSString.slice text i (i + 1)) = true
       · rw [← invariant_2, labelFrom_blank text i started pending h_loop hb]
         all_goals (exfalso; subst_vars; simp_all)
       · rw [← invariant_2, labelFrom_kept text i started pending h_loop hb]
         all_goals first
           | (simp only [String.append_assoc]; done)
           | (exfalso; subst_vars; simp_all))

prove_correct isDecision by
  velvet_vcgen [isDecision] with (expose_names; try finish)
  all_goals (simp [Pure.isDecision])

prove_correct mermaidClass by
  velvet_vcgen [mermaidClass] with (expose_names; try finish)
  all_goals (intro h; subst h; simp [Pure.mermaidClass])

prove_correct stationText by
  velvet_vcgen [stationText] with (expose_names; try finish)
  all_goals (unfold Pure.stationText Pure.isDecision; simp)

prove_correct stationLabel by
  velvet_vcgen [stationLabel] with finish

prove_correct stationNode by
  velvet_vcgen [stationNode] with (expose_names; try finish)
  all_goals (intro h; unfold Pure.stationNode Pure.isDecision; simp [h])

prove_correct answerOf by
  velvet_vcgen [answerOf] with (expose_names; try finish)
  all_goals (intro h; unfold Pure.answerOf Pure.isDecision; split_ifs <;> simp_all <;> omega)

prove_correct backAnswer by
  velvet_vcgen [backAnswer] with (expose_names; try finish)
  all_goals (intro h; unfold Pure.backAnswer; simp [h])

open Mermaid in
prove_correct stepLine by
  velvet_vcgen [stepLine] with (expose_names)
  all_goals (
    have e1 : a_1 = Pure.stationLabel station := by rw [ensures_2, ensures_1, Pure.stationLabel, stationText_eq]
    have e3 : a_3 = Pure.stationLabel next := by rw [ensures_2_1, ensures_1_2, Pure.stationLabel, stationText_eq]
    rw [e1] at ensures_1_4 ensures_2_2
    rw [e3] at ensures_1_6 ensures_2_4
    rw [stationNode_of station _ a_4 ensures_1_4 ensures_2_2, stationNode_of next _ a_6 ensures_1_6 ensures_2_4,
      answer_of station.milestone a_5 ensures_1_5 ensures_2_3 ensures_3]
    all_goals simp only [String.append_assoc])

open Mermaid in
prove_correct nodeLine by
  velvet_vcgen [nodeLine] with (expose_names)
  all_goals (
    have e1 : a_1 = Pure.stationLabel station := by rw [ensures_2, ensures_1, Pure.stationLabel, stationText_eq]
    rw [e1] at ensures_1_2 ensures_2_1
    rw [stationNode_of station _ a_2 ensures_1_2 ensures_2_1])

open Mermaid in
prove_correct moveLine by
  velvet_vcgen [moveLine] with (expose_names)
  all_goals (rw [ensures_2_1, back_of move.from a ensures_1 ensures_2])

prove_correct stepCount by
  velvet_vcgen [stepCount] with finish

prove_correct lineAt by
  velvet_vcgen [lineAt] with finish

prove_correct hasMilestone by
  velvet_vcgen [hasMilestone] with finish

prove_correct wayOut by
  velvet_vcgen [wayOut] with finish

prove_correct ascending by
  velvet_vcgen [ascending] with finish

open Mermaid in
prove_correct drawsMilestone by
  velvet_vcgen [drawsMilestone] with (expose_names; try finish)
  all_goals first
    | exact (hasMilestone_zero stations m).symm
    | (rw [hasMilestone_succ stations m i h_loop]; simp_all)

prove_correct keptBefore by
  velvet_vcgen [keptBefore] with finish

set_option maxHeartbeats 1600000 in
open Mermaid in
prove_correct mermaidChart by
  velvet_vcgen [mermaidChart] with (expose_names)
  all_goals (try (exact Mermaid.ascending_lt stations stations.size require_1 (le_refl _)))
  all_goals first
    | (intro hpos; exfalso; omega)
    | (simp; done)
    | skip
  all_goals (try (have hpos : 0 < stations.size := by omega
                  simp only [hpos, true_implies]))
  all_goals (try subst_vars)
  all_goals (try simp only [imp_and, forall_and] at *)
  all_goals (repeat' apply And.intro)
  all_goals (try intro k hk)
  all_goals (try intro hk)
  all_goals (have hsc := stepCount_cases stations.size)
  all_goals (obtain ⟨hw1, hw0⟩ := wayOut_cases stations
             by_cases hsec : Pure.hasMilestone stations 6 stations.size = true
             all_goals first
               | have hw := hw1 hsec
               | have hw := hw0 (by simpa using hsec))
  all_goals (have hk0 := keptBefore_zero stations moves)
  all_goals (try (have hj : j = moves.size := by omega
                  subst hj))
  all_goals (try simp only [Array.size_push] at *)
  all_goals (try simp (disch := ((try simp only [Array.size_push]); omega)) only [push_get_lt, push_get_at])
  all_goals first
    | omega
    | assumption
    | contradiction
    | rfl
    | (simp; done)
    | (exact invariant_10 (by omega))
    | (exact invariant_4.2.2 k (by omega))
    | (exact invariant_8.2 k (by omega))
    | (exact invariant_9.2 hk)
    | (exact invariant_11.2 k (by omega))
    | (rw [lineAt_lt (by (try simp only [Array.size_push]); omega)]
       simp (disch := ((try simp only [Array.size_push]); omega)) only [push_get_lt, push_get_at]
       rw [← lineAt_lt (by omega)]
       exact invariant_11.2 k (by omega))
    | (by_cases hlt : k < «at»
       · rw [push_get_lt (by omega)]; exact invariant_4.2.2 k hlt
       · rw [push_get_at (by omega), (by omega : k = «at»)])
    | (by_cases hlt : k < j
       · rw [lineAt_lt (by simp only [Array.size_push]; omega), push_get_lt (by omega), ← lineAt_lt (by omega)]
         exact invariant_11.2 k hlt
       · rw [lineAt_lt (by simp only [Array.size_push]; omega), push_get_at (by omega), (by omega : k = j)])
    | (rw [keptBefore_succ stations moves j (by omega)]; split_ifs <;> simp_all <;> omega)
    | (rw [keptBefore_skip stations moves j (by omega) (by assumption)]; omega)
    | (intro hf ht hd
       by_cases hkj : k < j
       · have hlt := keptBefore_lt stations moves k j hkj (by omega) hf ht hd
         rw [lineAt_lt (by simp only [Array.size_push]; omega), push_get_lt (by omega), ← lineAt_lt (by omega)]
         exact invariant_11 k hkj (by omega) hf ht hd
       · have hkj' : k = j := by omega
         subst hkj'
         rw [lineAt_lt (by simp only [Array.size_push]; omega), push_get_at (by omega)])
    | (intro hf ht hd
       by_cases hkj : k < j
       · exact invariant_11 k hkj (by omega) hf ht hd
       · have hkj' : k = j := by omega
         subst hkj'
         exfalso; simp_all)
    | (intro hf ht hd; exact invariant_11 k (by omega) (by omega) hf ht hd)
    | (intro ht hd
       have hf : Pure.hasMilestone stations moves[k]!.from stations.size = true := by assumption
       have hlt := keptBefore_lt stations moves k moves.size (by omega) (le_refl _) hf ht hd
       rw [lineAt_lt (by simp only [Array.size_push]; omega)]
       simp (disch := ((try simp only [Array.size_push]); omega)) only [push_get_lt]
       rw [← lineAt_lt (by omega)]
       exact invariant_11 k (by omega) (by omega) hf ht hd)

prove_correct spotReviewersDiamond by
  velvet_vcgen [spotReviewersDiamond] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotApprovalDiamond by
  velvet_vcgen [spotApprovalDiamond] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotRedoneBox by
  velvet_vcgen [spotRedoneBox] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotStoppedSecurity by
  velvet_vcgen [spotStoppedSecurity] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotDottedAhead by
  velvet_vcgen [spotDottedAhead] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotApprovalAnswersYes by
  velvet_vcgen [spotApprovalAnswersYes] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotSolidProven by
  velvet_vcgen [spotSolidProven] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotDoneToDone by
  velvet_vcgen [spotDoneToDone] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotDoneToStopped by
  velvet_vcgen [spotDoneToStopped] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotMoveBack by
  velvet_vcgen [spotMoveBack] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotEditBack by
  velvet_vcgen [spotEditBack] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotClockCleaned by
  velvet_vcgen [spotClockCleaned] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_1]; chart_eval)

prove_correct spotLabelCleaned by
  velvet_vcgen [spotLabelCleaned] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_2]; label_eval)

prove_correct spotLabelKeeps by
  velvet_vcgen [spotLabelKeeps] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_2]; label_eval)

prove_correct spotTwoStations by
  velvet_vcgen [spotTwoStations] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have h2 := ensures_2 (by simp)
    have h3 := ensures_3 (by simp)
    have h4 := (ensures_4 0 (by simp)).2
    have hw : Pure.wayOut #[{ milestone := 0, status := "done", tries := "", redone := 0 }, { milestone := 1, status := "now", tries := "", redone := 1 }] = 0 := by simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk1 : Pure.keptBefore #[{ milestone := 0, status := "done", tries := "", redone := 0 }, { milestone := 1, status := "now", tries := "", redone := 1 }] #[{ «from» := 1, «to» := 0, clock := "14:02" }] 1 = 1 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have hk0 : Pure.keptBefore #[{ milestone := 0, status := "done", tries := "", redone := 0 }, { milestone := 1, status := "now", tries := "", redone := 1 }] #[{ «from» := 1, «to» := 0, clock := "14:02" }] 0 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have h7 := ensures_7 (by simp) 0 (by simp) (by simp +decide [Pure.hasMilestone]) (by simp +decide [Pure.hasMilestone]) (by simp +decide)
    rw [hw] at h2 h7
    rw [hk0] at h7
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk1] at h2 h4 h7
    simp +decide only [↓reduceIte] at h2 h7
    first
      | omega
      | exact h3
      | (rw [h4]; simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ]; chart_eval)
      | (rw [← Mermaid.lineAt_lt (by omega), h7]; simp only [List.getElem!_toArray, List.getElem!_cons_zero]; chart_eval))

prove_correct spotOneStation by
  velvet_vcgen [spotOneStation] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have h2 := ensures_2 (by simp)
    have h5 := (ensures_5 (by simp)).2
    have hw : Pure.wayOut #[{ milestone := 0, status := "now", tries := "", redone := 0 }] = 0 := by simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk : Pure.keptBefore #[{ milestone := 0, status := "now", tries := "", redone := 0 }] #[] 0 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    rw [hw] at h2
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk] at h2
    simp +decide only [↓reduceIte] at h2
    first
      | omega
      | (rw [h5]; simp only [List.getElem!_toArray, List.getElem!_cons_zero]; chart_eval))

prove_correct spotSecurityWayOut by
  velvet_vcgen [spotSecurityWayOut] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have hw : Pure.wayOut #[{ milestone := 5, status := "done", tries := "", redone := 0 }, { milestone := 6, status := "now", tries := "", redone := 0 }] = 1 := by
      simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk : Pure.keptBefore #[{ milestone := 5, status := "done", tries := "", redone := 0 }, { milestone := 6, status := "now", tries := "", redone := 0 }] #[] 0 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have h2 := ensures_2 (by simp)
    have h4 := (ensures_4 0 (by simp)).2
    have h6 := ensures_6 (by simp) hw
    rw [hw] at h2
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk] at h2 h4 h6
    simp +decide only [↓reduceIte] at h2 h6
    first
      | omega
      | exact h6
      | (rw [h4]; simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ]; chart_eval))

prove_correct spotNoPhantomStation by
  velvet_vcgen [spotNoPhantomStation] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have h2 := ensures_2 (by simp)
    have h5 := (ensures_5 (by simp)).2
    have hw : Pure.wayOut #[{ milestone := 0, status := "now", tries := "", redone := 0 }] = 0 := by simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk : Pure.keptBefore #[{ milestone := 0, status := "now", tries := "", redone := 0 }] #[{ «from» := 6, «to» := 0, clock := "14:02" }] 1 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    rw [hw] at h2
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk] at h2
    simp +decide only [↓reduceIte] at h2
    first
      | omega
      | (rw [h5]; simp only [List.getElem!_toArray, List.getElem!_cons_zero]; chart_eval))

prove_correct spotKeptBetweenPhantoms by
  velvet_vcgen [spotKeptBetweenPhantoms] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have h2 := ensures_2 (by simp)
    have hw : Pure.wayOut #[{ milestone := 0, status := "done", tries := "", redone := 0 }, { milestone := 1, status := "now", tries := "", redone := 1 }] = 0 := by simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk3 : Pure.keptBefore #[{ milestone := 0, status := "done", tries := "", redone := 0 }, { milestone := 1, status := "now", tries := "", redone := 1 }] #[{ «from» := 6, «to» := 0, clock := "14:02" }, { «from» := 1, «to» := 0, clock := "14:05" }, { «from» := 2, «to» := 1, clock := "14:07" }] 3 = 1 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have hk1 : Pure.keptBefore #[{ milestone := 0, status := "done", tries := "", redone := 0 }, { milestone := 1, status := "now", tries := "", redone := 1 }] #[{ «from» := 6, «to» := 0, clock := "14:02" }, { «from» := 1, «to» := 0, clock := "14:05" }, { «from» := 2, «to» := 1, clock := "14:07" }] 1 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have h7 := ensures_7 (by simp) 1 (by simp) (by simp +decide [Pure.hasMilestone]) (by simp +decide [Pure.hasMilestone]) (by simp +decide)
    rw [hw] at h2 h7
    rw [hk1] at h7
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk3] at h2 h7
    simp +decide only [↓reduceIte] at h2 h7
    first
      | omega
      | (rw [← Mermaid.lineAt_lt (by omega), h7]; simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ]; chart_eval))

prove_correct spotNoStations by
  velvet_vcgen [spotNoStations] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (exact ensures_1 (by simp))

prove_correct spotLabelSyntaxGone by
  velvet_vcgen [spotLabelSyntaxGone] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (rw [ensures_2]; label_eval)

prove_correct spotNoPhantomTarget by
  velvet_vcgen [spotNoPhantomTarget] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have h2 := ensures_2 (by simp)
    have hw : Pure.wayOut #[{ milestone := 2, status := "now", tries := "", redone := 0 }] = 0 := by simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk : Pure.keptBefore #[{ milestone := 2, status := "now", tries := "", redone := 0 }] #[{ «from» := 2, «to» := 1, clock := "14:02" }] 1 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    rw [hw] at h2
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk] at h2
    simp +decide only [↓reduceIte] at h2
    omega)

prove_correct spotDuplicateMilestone by
  velvet_vcgen [spotDuplicateMilestone] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (simp +decide [Pure.spotDuplicateMilestone, Pure.ascending])

prove_correct spotSparseInOrder by
  velvet_vcgen [spotSparseInOrder] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (simp +decide [Pure.spotSparseInOrder, Pure.ascending])

prove_correct spotOnlyMovesBack by
  velvet_vcgen [spotOnlyMovesBack] with (expose_names)
  all_goals (try (unfold Pure.ascending; simp +decide [Pure.ascending]; done))
  all_goals (
    have h2 := ensures_2 (by simp)
    have hw : Pure.wayOut #[{ milestone := 0, status := "done", tries := "", redone := 1 }, { milestone := 1, status := "now", tries := "", redone := 0 }] = 0 := by simp +decide [Pure.wayOut, Pure.hasMilestone]
    have hk3 : Pure.keptBefore #[{ milestone := 0, status := "done", tries := "", redone := 1 }, { milestone := 1, status := "now", tries := "", redone := 0 }] #[{ «from» := 0, «to» := 1, clock := "14:02" }, { «from» := 1, «to» := 0, clock := "14:03" }, { «from» := 1, «to» := 1, clock := "14:04" }] 3 = 1 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have hk1 : Pure.keptBefore #[{ milestone := 0, status := "done", tries := "", redone := 1 }, { milestone := 1, status := "now", tries := "", redone := 0 }] #[{ «from» := 0, «to» := 1, clock := "14:02" }, { «from» := 1, «to» := 0, clock := "14:03" }, { «from» := 1, «to» := 1, clock := "14:04" }] 1 = 0 := by simp +decide [Pure.keptBefore, Pure.hasMilestone]
    have h7 := ensures_7 (by simp) 1 (by simp) (by simp +decide [Pure.hasMilestone]) (by simp +decide [Pure.hasMilestone]) (by simp +decide)
    rw [hw] at h2 h7
    rw [hk1] at h7
    simp +decide only [List.size_toArray, List.length_cons, List.length_nil, Pure.stepCount, hk3] at h2 h7
    simp +decide only [↓reduceIte] at h2 h7
    first
      | omega
      | (rw [← Mermaid.lineAt_lt (by omega), h7]; simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ]; chart_eval))
