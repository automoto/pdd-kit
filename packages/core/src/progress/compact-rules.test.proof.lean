import «compact-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each proof test of compact-rules.ts follows from the rules' contracts, which name only their parameters.

prove_correct spotNarrowestPitch by
  velvet_vcgen [spotNarrowestPitch] with (expose_names; try finish)
  all_goals (simp only [Pure.spotNarrowestPitch]; have := pitchFor_spec 20; omega)

prove_correct spotPitchThree by
  velvet_vcgen [spotPitchThree] with (expose_names; try finish)
  all_goals (simp only [Pure.spotPitchThree]; have := pitchFor_spec 28; omega)

prove_correct spotPitchSeven by
  velvet_vcgen [spotPitchSeven] with (expose_names; try finish)
  all_goals (simp only [Pure.spotPitchSeven]; have := pitchFor_spec 56; omega)

prove_correct spotWidestPitch by
  velvet_vcgen [spotWidestPitch] with (expose_names; try finish)
  all_goals (simp only [Pure.spotWidestPitch]; have := pitchFor_spec 500; omega)

prove_correct spotLineTooNarrow by
  velvet_vcgen [spotLineTooNarrow] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLineTooNarrow]; have := lineFits_spec 19; cases h : lineFits 19 <;> simp_all)

prove_correct spotRunAtNow by
  velvet_vcgen [spotRunAtNow] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotRunAtNow]
    have h := runStation_spec #["done", "now", "to-do"]
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h
    obtain ⟨⟨h0, h1⟩, h3, -, -⟩ := h
    obtain ⟨hlt, hnow, hbef⟩ := h3 ⟨1, by decide, by decide⟩
    have : runStation #["done", "now", "to-do"] = 0 ∨ runStation #["done", "now", "to-do"] = 1 ∨ runStation #["done", "now", "to-do"] = 2 := by omega
    rcases this with e | e | e
    · rw [e] at hnow; simp at hnow
    · exact e
    · exact absurd (hbef 1 (by omega)) (by decide))

prove_correct spotRunFinished by
  velvet_vcgen [spotRunFinished] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotRunFinished]
    have h := runStation_spec #["done", "done", "done"]
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h
    obtain ⟨⟨h0, h1⟩, -, h4, -⟩ := h
    obtain ⟨hlt, hdone, hafter⟩ := h4 (by decide) ⟨2, by decide, by decide⟩
    have : runStation #["done", "done", "done"] = 0 ∨ runStation #["done", "done", "done"] = 1 ∨ runStation #["done", "done", "done"] = 2 := by omega
    rcases this with e | e | e
    · exact absurd (hafter 1 (by omega) (by decide)) (by decide)
    · exact absurd (hafter 2 (by omega) (by decide)) (by decide)
    · exact e)

prove_correct spotRunNotStarted by
  velvet_vcgen [spotRunNotStarted] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotRunNotStarted]
    have h := runStation_spec #["to-do", "to-do"]
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h
    exact h.2.2.2 (by decide) (by decide))

prove_correct spotHooksStack by
  velvet_vcgen [spotHooksStack] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotHooksStack]
    have h := hookRows_spec #[1, 1] #["1", "1"] 2 20 rfl
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h
    obtain ⟨hs, h2, h3, h4, -⟩ := h
    have a0 := h2 0 (by decide); have a1 := h2 1 (by decide)
    have b0 := h3 0 (by decide); have b1 := h3 1 (by decide)
    have c := h4 0 1 (by decide) (by decide)
    simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ] at a0 a1 c
    have l1 : ("1" : String).length = 1 := by decide
    simp only [l1] at a0 a1 c
    first
      | omega
      | (constructor <;> omega)
      | (refine ⟨hs, ?_, ?_⟩ <;> omega))

prove_correct spotNoHook by
  velvet_vcgen [spotNoHook] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotNoHook]
    have h := hookRows_spec #[0, 2] #["0", "2"] 4 40 rfl
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h
    obtain ⟨hs, h2, h3, -, h5⟩ := h
    have a0 := h2 0 (by decide); have a1 := h2 1 (by decide)
    have b0 := h3 0 (by decide); have b1 := h3 1 (by decide)
    have m := h5 1 0 (by decide)
    simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ] at a0 a1 m
    have l0 : ("0" : String).length = 1 := by decide
    have l2 : ("2" : String).length = 1 := by decide
    simp only [l0, l2] at a0 a1 m
    by_cases hpos : (0 : Int) < (hookRows #[0, 2] #["0", "2"] 4 40)[1]!
    · obtain ⟨a, ha, e, -⟩ := m (by exact_mod_cast hpos)
      have : a = 0 := by omega
      subst this; omega
    · first
        | omega
        | (constructor <;> omega)
        | (refine ⟨hs, ?_, ?_⟩ <;> omega))

prove_correct spotStagesProve by
  velvet_vcgen [spotStagesProve] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotStagesProve]
    have h := stagesShown_spec 2 20 1 (by decide) (by decide)
    obtain ⟨-, -, -, -, -, h6, -, h8, -, -, h11⟩ := h
    have hp := (h6 rfl).mpr (by decide)
    have hl := (h8 (by decide)).mpr (by decide)
    first
      | exact hp
      | exact hl
      | (intro hs; have := ((h11 (by decide)).mp hs).2; simp [hp] at this))

prove_correct spotStagesShip by
  velvet_vcgen [spotStagesShip] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotStagesShip]
    have h := stagesShown_spec 2 20 2 (by decide) (by decide)
    obtain ⟨-, -, -, -, -, -, h7, h8, -, h10, -⟩ := h
    have hs := (h7 rfl).mpr (by decide)
    have hl := (h8 (by decide)).mpr (by decide)
    first
      | exact hs
      | exact hl
      | (intro hp; have := ((h10 rfl).mp hp).2; simp [hs] at this))

prove_correct spotChosenFits by
  velvet_vcgen [spotChosenFits] with (expose_names; try finish)
  all_goals (simp only [Pure.spotChosenFits]; rw [panelDrawing_spec]; decide)

prove_correct spotTooTall by
  velvet_vcgen [spotTooTall] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTooTall]; rw [panelDrawing_spec]; decide)

prove_correct spotCutsText by
  velvet_vcgen [spotCutsText] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCutsText]; rw [panelDrawing_spec]; decide)

prove_correct spotTooNarrow by
  velvet_vcgen [spotTooNarrow] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTooNarrow]; rw [panelDrawing_spec]; decide)

prove_correct spotForced by
  velvet_vcgen [spotForced] with (expose_names; try finish)
  all_goals (simp only [Pure.spotForced]; rw [panelDrawing_spec]; decide)
