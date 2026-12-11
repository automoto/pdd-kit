import «pal-output-rules.def»
import «pal-output-rules.spec»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false

/-- Computes the rules on the lines a spot writes out in full, as each spot function's goal asks. -/
macro "out_eval" : tactic =>
  `(tactic| simp (config := { decide := true }) [Pure.palWrote, Pure.isTargetFact, Pure.isGlobalFact, Pure.isLiteralFact,
    Pure.isExternalWindow, Pure.lineAt, Pure.startsWithText, Pure.endsWithText, Pure.digitsFrom, Pure.isDigit,
    Pure.bodyAt, Pure.headKind, Pure.letValueFrom, Pure.indentedEnd, Pure.isIndented, Pure.spaceEnd, Pure.isSpace,
    littleEndian, ptr64, maxAlign, literalHead, literalTail])


prove_correct lineAt by
  velvet_vcgen [lineAt] with (expose_names; try finish)

prove_correct startsWithText by
  velvet_vcgen [startsWithText] with (expose_names; try finish)

prove_correct endsWithText by
  velvet_vcgen [endsWithText] with (expose_names; try finish)

prove_correct isDigit by
  velvet_vcgen [isDigit] with (expose_names; try finish)

prove_correct digitsFrom by
  velvet_vcgen [digitsFrom] with (expose_names; try finish)

prove_correct isSpace by
  velvet_vcgen [isSpace] with (expose_names; try finish)

prove_correct spaceEnd by
  velvet_vcgen [spaceEnd] with (expose_names; try finish)

prove_correct isTargetFact by
  velvet_vcgen [isTargetFact] with (expose_names; try finish)
  unfold Pure.isTargetFact
  have hA : "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == ".length = 77 := by rfl
  simp only [littleEndian, ptr64, maxAlign, Pure.startsWithText, PalOutputRules.digitsFrom_iff, hA]
  by_cases h1 : line = "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true" <;>
  by_cases h2 : line = "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == false" <;>
  by_cases h3 : line = "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true" <;>
  by_cases h4 : line = "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == false" <;> simp_all
  omega

prove_correct isGlobalFact by
  velvet_vcgen [isGlobalFact] with (expose_names; try finish)
  simp [Pure.isGlobalFact]

prove_correct isLiteralFact by
  velvet_vcgen [isLiteralFact] with (expose_names; try finish)
  unfold Pure.isLiteralFact
  have hH : "assume val acquire_literal_".length = 27 := by rfl
  have hT : " : unit -> stt_ghost unit emp_inames emp".length = 40 := by rfl
  simp only [literalHead, literalTail, Pure.startsWithText, Pure.endsWithText, PalOutputRules.digitsFrom_iff, hH, hT]
  simp
  intro hlen
  constructor
  · rintro ⟨⟨_, ha⟩, ⟨_, hb⟩, hc⟩
    exact ⟨ha, hb, hc⟩
  · rintro ⟨ha, hb, hc⟩
    exact ⟨⟨by omega, ha⟩, ⟨by omega, hb⟩, hc⟩

prove_correct isExternalWindow by
  velvet_vcgen [isExternalWindow] with (expose_names; try finish)
  unfold Pure.isExternalWindow
  split <;> simp_all
  omega

prove_correct palWrote by
  velvet_vcgen [palWrote] with (expose_names; try finish)
  simp [Pure.palWrote]

prove_correct headKind by
  velvet_vcgen [headKind] with (expose_names; try finish)
  unfold Pure.headKind
  split_ifs <;> simp_all

prove_correct isIndented by
  velvet_vcgen [isIndented] with (expose_names; try finish)
  unfold Pure.isIndented
  constructor
  · intro h
    simp at h
    obtain ⟨h1, h2⟩ := h
    refine ⟨Pure.spaceEnd line 0, h1, h2, ?_, ?_⟩
    · simp [PalOutputRules.spaceEnd_stop line 0 h2]
    · intro i hi
      exact PalOutputRules.spaceEnd_spaces line 0 i (by omega) hi
  · rintro ⟨j, h1, h2, h3, h4⟩
    have heq := PalOutputRules.spaceEnd_eq line 0 j (by omega) h2 (fun i _ hi => h4 i hi) (by simpa using h3)
    simp [heq]
    omega

prove_correct indentedEnd by
  velvet_vcgen [indentedEnd] with (expose_names; try finish)

prove_correct letValueFrom by
  velvet_vcgen [letValueFrom] with (expose_names; try finish)

prove_correct bodyAt by
  velvet_vcgen [bodyAt] with (expose_names; try finish)

prove_correct definesBody by
  velvet_vcgen [definesBody] with (expose_names; try finish)

prove_correct spotTargetFact by
  velvet_vcgen [spotTargetFact] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotMaxAlign by
  velvet_vcgen [spotMaxAlign] with (expose_names; try finish)
  all_goals (unfold Pure.spotMaxAlign; out_eval)

prove_correct spotMaxAlignNoNumber by
  velvet_vcgen [spotMaxAlignNoNumber] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotTargetFactLonger by
  velvet_vcgen [spotTargetFactLonger] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotGlobalFact by
  velvet_vcgen [spotGlobalFact] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotGlobalFactElsewhere by
  velvet_vcgen [spotGlobalFactElsewhere] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotLiteralFact by
  velvet_vcgen [spotLiteralFact] with (expose_names; try finish)
  all_goals (unfold Pure.spotLiteralFact; out_eval)

prove_correct spotLiteralOtherType by
  velvet_vcgen [spotLiteralOtherType] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotPureDeclaration by
  velvet_vcgen [spotPureDeclaration] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotPureOtherName by
  velvet_vcgen [spotPureOtherName] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotNameAsWritten by
  velvet_vcgen [spotNameAsWritten] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotExternalBody by
  velvet_vcgen [spotExternalBody] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotExternalWithoutComment by
  velvet_vcgen [spotExternalWithoutComment] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotUnknownSource by
  velvet_vcgen [spotUnknownSource] with (expose_names; try finish)
  all_goals out_eval

prove_correct spotFnBody by
  velvet_vcgen [spotFnBody] with (expose_names; try finish)
  rw [ensures_1]
  exact ⟨0, by simp, by out_eval⟩

prove_correct spotFnWithoutBody by
  velvet_vcgen [spotFnWithoutBody] with (expose_names; try finish)
  cases a
  · rfl
  · exfalso
    obtain ⟨pos, hlt, hb⟩ := ensures_1.mp rfl
    simp at hlt
    have h : pos = 0 ∨ pos = 1 ∨ pos = 2 ∨ pos = 3 := by omega
    rcases h with rfl | rfl | rfl | rfl <;> revert hb <;> out_eval

prove_correct spotLetValue by
  velvet_vcgen [spotLetValue] with (expose_names; try finish)
  rw [ensures_1]
  exact ⟨0, by simp, by out_eval⟩

prove_correct spotLetDeclarationOnly by
  velvet_vcgen [spotLetDeclarationOnly] with (expose_names; try finish)
  cases a
  · rfl
  · exfalso
    obtain ⟨pos, hlt, hb⟩ := ensures_1.mp rfl
    simp at hlt
    have h : pos = 0 ∨ pos = 1 ∨ pos = 2 := by omega
    rcases h with rfl | rfl | rfl <;> revert hb <;> out_eval
