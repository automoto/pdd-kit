import «compact.def»
import «compact.spec»
import Mathlib.Tactic.IntervalCases

/-! Proofs of compact.ts. compactDrawing is one expression over its slots, so each promise is checked slot by slot:
`interval_cases` names each slot, `cd_simp` reads the piece there, and omega closes the arithmetic with the facts the
rules' contracts give (`cd_facts`). -/
set_option velvet.semantics.termination "total"
open Compact

prove_correct digitChar by
  velvet_vcgen [digitChar] with (expose_names; try finish)
  all_goals (unfold Pure.digitChar; rfl)

prove_correct tensOf by
  velvet_vcgen [tensOf] with (expose_names; try finish)
  all_goals (intro h; unfold Pure.tensOf; split_ifs <;> omega)

prove_correct digitsOf by
  velvet_vcgen [digitsOf] with (expose_names; try finish)
  all_goals (intro h0 h1; first | exact digitsOf_one n (by omega) (by omega) | exact digitsOf_two n (by omega) (by omega))

prove_correct plainChar by
  velvet_vcgen [plainChar] with (expose_names; try finish)
  all_goals (unfold Pure.plainChar; simp)

prove_correct statusWord by
  velvet_vcgen [statusWord] with (expose_names; try finish)
  all_goals (unfold Pure.statusWord; rfl)

prove_correct cutMark by
  velvet_vcgen [cutMark] with (expose_names; try finish)
  all_goals (unfold Pure.cutMark; split_ifs <;> first | rfl | decide | simp_all)

prove_correct joinAll by
  velvet_vcgen [joinAll] with (expose_names; try finish)
  all_goals (intro h; rw [Pure.joinAll]; split_ifs <;> first | rfl | omega)

prove_correct wordsIn by
  velvet_vcgen [wordsIn] with (expose_names; try finish)
  all_goals (unfold Pure.wordsIn; rfl)

prove_correct tailFor by
  velvet_vcgen [tailFor] with finish

prove_correct labelFor by
  velvet_vcgen [labelFor] with (expose_names; try finish)
  all_goals (
    have hp := labelFor_post name words room ascii (by omega) require_2 ⟨require_3, require_4⟩
    first | exact hp.1 | exact hp.2.1 | exact hp.2.2.1 | exact hp.2.2.2 | (simp only [natCast_eq] at *; first | exact hp.1 | exact hp.2.1 | exact hp.2.2.1 | exact hp.2.2.2))

prove_correct pieceAt by
  velvet_vcgen [pieceAt] with (expose_names; try finish)
  all_goals (unfold Pure.pieceAt; split_ifs <;> simp_all)
prove_correct lineRun by
  velvet_vcgen [lineRun] with (expose_names; try finish)
  all_goals (unfold Pure.lineRun; split_ifs <;> rfl)
prove_correct gapColumn by
  velvet_vcgen [gapColumn] with (expose_names; try finish)
  all_goals (rw [gapColumn_eq])
prove_correct statusAt by
  velvet_vcgen [statusAt] with (expose_names; try finish)
  all_goals (unfold Pure.statusAt; split_ifs <;> simp_all)
prove_correct pickStatus by
  velvet_vcgen [pickStatus] with finish
prove_correct pickWords by
  velvet_vcgen [pickWords] with (expose_names; try finish)
  all_goals (unfold Pure.pickWords; split_ifs <;> simp_all <;> (intro a b; omega))
prove_correct markPiece by
  velvet_vcgen [markPiece] with finish
prove_correct gapPiece by
  velvet_vcgen [gapPiece] with finish
prove_correct countAt by
  velvet_vcgen [countAt] with (expose_names; try finish)
  all_goals (unfold Pure.countAt; split_ifs <;> simp_all)
prove_correct stringAt by
  velvet_vcgen [stringAt] with (expose_names; try finish)
  all_goals (unfold Pure.stringAt; split_ifs <;> simp_all)
prove_correct flagAt by
  velvet_vcgen [flagAt] with (expose_names; try finish)
  all_goals (unfold Pure.flagAt; split_ifs <;> simp_all)
prove_correct hookRowAt by
  velvet_vcgen [hookRowAt] with (expose_names; try finish)
  all_goals (unfold Pure.hookRowAt; split_ifs <;> simp_all)
prove_correct hookText by
  velvet_vcgen [hookText] with finish
prove_correct hookPiece by
  velvet_vcgen [hookPiece] with finish
prove_correct stagePiece by
  velvet_vcgen [stagePiece] with finish

set_option hygiene false in
macro "cd_simp" : tactic => `(tactic| simp only [Pure.compactDrawing, Pure.pieceAt, List.size_toArray, List.length_cons,
  List.length_nil, List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ, Nat.reduceAdd, Nat.reduceMul,
  ↓reduceIte, Nat.reduceLT, Nat.lt_irrefl, Int.reduceToNat, Int.reduceLE, Int.reduceLT, Int.reduceAdd, Int.reduceMul,
  Nat.cast_zero, Nat.cast_one, mul_zero, add_zero, zero_add, ge_iff_le, and_self, true_and, and_true, mark_row, mark_col, mark_text, mark_tone, gap_row, gap_col, gap_col1, gap_col2,
  gap_col3, hook_col0, hook_col1, hook_col2, hook_text0, hook_text1, hook_text2, hook_tone0, hook_tone1, hook_tone2,
  stage_row, stage_col, stage_text, stage_tone, compactColumn_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one,
  lineMarkOf_length, lineGlyph_length, gap_len1, gap_len2 (h := hp13), gap_len3, String.length_append, String.length_empty, Nat.cast_add, open_length, close_length, plan_length, prove_length, ship_length, natCast_eq])

set_option hygiene false in
macro "cd_facts" : tactic => `(tactic| (
  have hp := pitch_facts width (by omega)
  have hr := hookRows_spec redone redoneTexts (pitchFor width) width (by omega)
  have hc := hookRowCount_spec (hookRows redone redoneTexts (pitchFor width) width)
  have hrs : 0 ≤ runStation statuses ∧ runStation statuses < 8 := by
    have h := (runStation_spec statuses).1
    rcases h with ⟨h1, h2⟩
    rcases h2 with h2 | h2 <;> omega
  have hp13 : pitchFor width ≤ 13 := by omega
  have hra : ∀ k : Nat, k < 8 → Pure.hookRowAt (hookRows redone redoneTexts (pitchFor width) width) k = (hookRows redone redoneTexts (pitchFor width) width)[k]! := by
    intro k hk; unfold Pure.hookRowAt; simp [hr.1, require_2, hk]
  have hsa : ∀ k : Nat, k < 8 → Pure.stringAt redoneTexts k = redoneTexts[k]! := by
    intro k hk; unfold Pure.stringAt; simp [require_3, hk]
  have hca : ∀ k : Nat, k < 8 → Pure.countAt redone k = redone[k]! := by
    intro k hk; unfold Pure.countAt; simp [require_2, hk]
  have hlt : ∀ k : Nat, k < 8 → (hookRows redone redoneTexts (pitchFor width) width)[k]! < hookRowCount (hookRows redone redoneTexts (pitchFor width) width) := by
    intro k hk; exact hc.2.1 k (by rw [hr.1]; omega)
  have hstat : ∀ k : Int, Pure.statusAt statuses k ≠ "selected" := by
    intro k; unfold Pure.statusAt
    split_ifs with hk
    · rcases require_7 k.toNat (by omega) with h | h | h | h <;> rw [h] <;> decide
    · decide
  have hpick : ∀ k : Int, Pure.pickStatus statuses k ≠ "selected" := by
    intro k; unfold Pure.pickStatus
    simp only [require_1, ne_eq, not_true_eq_false, ↓reduceIte]
    split_ifs <;> first
      | decide
      | (rcases require_7 0 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 1 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 2 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 3 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 4 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 5 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 6 (by decide) with h | h | h | h <;> rw [h] <;> decide)
      | (rcases require_7 7 (by decide) with h | h | h | h <;> rw [h] <;> decide)
  have hshown : ∀ k : Nat, k < 8 → ¬ Pure.hookRowAt (hookRows redone redoneTexts (pitchFor width) width) k ≥ 0 ∨
      2 + pitchFor width * k + 3 + ((Pure.stringAt redoneTexts k).length : Int) < width := by
    intro k hk
    rw [hra k hk, hsa k hk]
    by_cases h0 : (hookRows redone redoneTexts (pitchFor width) width)[k]! ≥ 0
    · right; exact ((hr.2.1 k (by omega)).mp h0).2
    · left; exact h0
  have hpr : pitchFor width * runStation statuses ≤ pitchFor width * 7 := Int.mul_le_mul_of_nonneg_left (by omega) (by omega)
  have hpr0 : 0 ≤ pitchFor width * runStation statuses := Int.mul_nonneg (by omega) (by omega)
  have hst := stagesShown_spec (pitchFor width) width (stageOf (runStation statuses)) (by omega) (stage_bounds _)
  -- labelFor's whole precondition, shown at the call: the room, the plain name, and the station's at most four plain words.
  have hl := labelFor_post (milestoneShortName (runStation statuses)) (Pure.pickWords words (runStation statuses)) (width - compactColumn (runStation statuses) (pitchFor width)) ascii (by rw [compactColumn_eq]; omega)
    (msn_plain _ hrs.1 hrs.2)
    (by rw [pick_words_eq words require_4 _ hrs.1 hrs.2]; exact require_10 _ (by omega))
  simp only [compactColumn_eq] at hl))

set_option hygiene false in
macro "cd_min" : tactic => `(tactic| simp only [Pure.compactDrawing, Pure.pieceAt, List.size_toArray, List.length_cons,
  List.length_nil, List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ, Nat.reduceAdd, Nat.reduceMul,
  ↓reduceIte, Nat.reduceLT, Nat.lt_irrefl, hook_row, hook_col0, hook_col1, hook_col2, hook_text1, compactColumn_eq, Nat.cast_ofNat,
  Int.reduceToNat, Int.reduceLE, Int.reduceLT, Int.reduceAdd, Int.reduceMul, Nat.cast_zero, Nat.cast_one, mul_zero, add_zero,
  zero_add, ge_iff_le, and_self, true_and, and_true])

set_option hygiene false in
macro "cd_min_all" : tactic => `(tactic| simp only [Pure.compactDrawing, Pure.pieceAt, List.size_toArray, List.length_cons,
  List.length_nil, List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ, Nat.reduceAdd, Nat.reduceMul,
  ↓reduceIte, Nat.reduceLT, Nat.lt_irrefl, hook_row, hook_col0, hook_col1, hook_col2, hook_text1, compactColumn_eq, Nat.cast_ofNat,
  Int.reduceToNat, Int.reduceLE, Int.reduceLT, Int.reduceAdd, Int.reduceMul, Nat.cast_zero, Nat.cast_one, mul_zero, add_zero,
  zero_add, ge_iff_le, and_self, true_and, and_true] at *)

set_option hygiene false in
macro "rows8" : tactic => `(tactic| (
  have r0 := hlt 0 (by decide); have r1 := hlt 1 (by decide); have r2 := hlt 2 (by decide); have r3 := hlt 3 (by decide)
  have r4 := hlt 4 (by decide); have r5 := hlt 5 (by decide); have r6 := hlt 6 (by decide); have r7 := hlt 7 (by decide)
  have a0 := hra 0 (by decide); have a1 := hra 1 (by decide); have a2 := hra 2 (by decide); have a3 := hra 3 (by decide)
  have a4 := hra 4 (by decide); have a5 := hra 5 (by decide); have a6 := hra 6 (by decide); have a7 := hra 7 (by decide)
  simp only [Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one] at a0 a1 a2 a3 a4 a5 a6 a7))

set_option hygiene false in
macro "cd_close" : tactic => `(tactic| ((try split_ifs) <;> (try simp only [String.length_empty, Nat.cast_zero, String.length_append, Nat.cast_add, open_length, close_length, hookGlyph_length, natCast_eq, Nat.cast_ofNat, plan_length, prove_length, ship_length] at *) <;> (try split_ifs at *) <;> omega))

set_option hygiene false in
macro "hook_close" : tactic => `(tactic| (
  have s0 := hshown 0 (by decide); have s1 := hshown 1 (by decide); have s2 := hshown 2 (by decide); have s3 := hshown 3 (by decide)
  have s4 := hshown 4 (by decide); have s5 := hshown 5 (by decide); have s6 := hshown 6 (by decide); have s7 := hshown 7 (by decide)
  cd_close))

set_option maxHeartbeats 20000000 in
prove_correct compactDrawing by
  velvet_vcgen [compactDrawing] with (expose_names)
  all_goals cd_facts
  case ensures_1 => cd_simp; omega
  case ensures_2 => cd_simp
  case ensures_3 => cd_simp
  case ensures_4 => cd_simp
  case ensures_5 => cd_simp
  case ensures_6 => cd_simp
  case ensures_7 => intro k hk; interval_cases k <;> cd_simp <;> simp
  case ensures_8 => intro i hi; interval_cases i <;> cd_simp <;> cd_close
  case ensures_9 => intro i hi; interval_cases i <;> cd_simp <;> cd_close
  case ensures_10 =>
    intro i hi
    interval_cases i <;> cd_simp
    · split_ifs with h
      · have := hst.1 h; simp only [plan_length, natCast_eq, Nat.cast_ofNat]; omega
      · simp only [String.length_empty, Nat.cast_zero]; omega
    · split_ifs with h
      · have := hst.2.1 h; simp only [prove_length, natCast_eq, Nat.cast_ofNat]; omega
      · simp only [String.length_empty, Nat.cast_zero]; omega
    · split_ifs with h
      · have := hst.2.2.1 h; simp only [ship_length, natCast_eq, Nat.cast_ofNat]; omega
      · simp only [String.length_empty, Nat.cast_zero]; omega
  case ensures_11 => intro i hi; interval_cases i <;> cd_simp <;> (try simp only [hookText_eq]) <;> hook_close
  case ensures_12 => intro i hi; interval_cases i <;> cd_simp
  case ensures_13 => intro i hi; interval_cases i <;> cd_simp <;> (try simp only [gap_len2 (h := hp13)]) <;> cd_close
  case ensures_14 => intro i hi; interval_cases i <;> cd_simp
  case ensures_15 => cd_simp
  case ensures_16 => intro i hi; interval_cases i <;> cd_simp
  case ensures_17 =>
    intro i j hij hj
    have e1 := hst.2.2.2.1
    by_cases hpl : (stagesShown (pitchFor width) width (stageOf (runStation statuses))).plan = true <;>
    by_cases hpr : (stagesShown (pitchFor width) width (stageOf (runStation statuses))).prove = true <;>
    by_cases hsh : (stagesShown (pitchFor width) width (stageOf (runStation statuses))).ship = true <;>
    interval_cases j <;> interval_cases i <;> cd_simp <;> simp [hpl, hpr, hsh, natCast_eq] <;> (try have := e1 hpr hsh) <;> omega
  case ensures_18 =>
    intro i hi hne
    rows8
    interval_cases i <;> cd_min_all <;> (first | (have hge := hook_ge (hne := hne)) | (have hge := (hookText_ne_iff _ _ _ _).mp hne)) <;> simp only [Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, a0, a1, a2, a3, a4, a5, a6, a7] at hge ⊢ <;> omega
  case ensures_19 =>
    intro a b hab hb h1 h2 hrow
    have hx := hr.2.2.2.1 a b hab (by omega)
    have ea := hra a (by omega)
    have eb := hra b (by omega)
    have ta := hsa a (by omega)
    interval_cases b <;> interval_cases a <;> cd_min_all <;>
      (have ga := (hookText_ne_iff _ _ _ _).mp h1) <;> (have gb := (hookText_ne_iff _ _ _ _).mp h2) <;>
      rw [hookText_shown _ _ _ _ ga] <;> simp only [String.length_append, hookGlyph_length, Nat.cast_add, natCast_eq] <;>
      (try simp only [Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one] at ga gb ⊢) <;>
      rw [ea] at ga hrow <;> rw [eb] at gb hrow <;> rw [ta] <;> (have := hx ga (by omega)) <;> split_ifs <;> simp only [Nat.cast_ofNat] at * <;> omega
  case ensures_20 => intro k hk; interval_cases k <;> cd_simp <;> simp [hookText_eq] <;> split_ifs <;> simp
  case ensures_21 =>
    intro k hk
    have e1 := hra k hk
    have e2 := hsa k hk
    have e3 := hca k hk
    have e4 := hr.2.1 k (by omega)
    interval_cases k <;> cd_min <;> rw [hookText_not_empty_iff] <;>
      (try simp only [Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one] at e1 e2 e3 ⊢) <;> rw [e1, e2, e3] <;> simpa [natCast_eq] using e4
  case ensures_22 =>
    intro k hk hne
    interval_cases k <;> cd_min_all <;>
      first | exact ⟨hookText_shown _ _ _ _ ((hookText_ne_iff _ _ _ _).mp hne), by simp⟩ | exact hookText_shown _ _ _ _ ((hookText_ne_iff _ _ _ _).mp hne)
  case ensures_23 => cd_simp
  case ensures_25 => cd_simp
  case ensures_26 => cd_simp
  case ensures_24 => cd_simp; intro h; exact hl.2.1 (by simpa [natCast_eq] using h)
  case ensures_27 => intro k hk; interval_cases k <;> cd_simp <;> simp
  case ensures_28 => intro k hk; interval_cases k <;> cd_simp <;> simp
  case ensures_29 => intro k hk; interval_cases k <;> cd_simp <;> split_ifs <;> simp_all
  case ensures_30 => intro k hk; interval_cases k <;> cd_simp <;> simp [gap_tone]
  case ensures_31 => cd_simp; decide
  case ensures_32 => cd_simp; decide
  case ensures_33 => intro k hk; interval_cases k <;> cd_simp <;> split_ifs <;> simp_all
  case ensures_34 => intro i hi; have hs0 := hpick (runStation statuses); interval_cases i <;> cd_simp <;> split_ifs <;> simp_all
  case ensures_35 => intro i hi; interval_cases i <;> cd_simp <;> split_ifs <;> decide
  case ensures_36 => intro hc; cd_simp; simp [hc]
  case ensures_37 => intro hc k hk; interval_cases k <;> cd_simp <;> simp only [gap_text1 (hc := hc), gap_text3 (hc := hc), ge_iff_le] <;> simp
  case ensures_38 => intro hc k hk; interval_cases k <;> cd_simp <;> simp [hc]
  case ensures_39 => cd_simp
  case ensures_40 => cd_simp
  case ensures_41 => cd_simp
  case ensures_42 => cd_simp
  case ensures_43 => cd_simp
  case ensures_44 => intro k hk; interval_cases k <;> cd_simp
  case ensures_45 => intro k hk; interval_cases k <;> cd_simp <;> simp only [gap_text1_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, zero_add, Int.reduceAdd]
  case ensures_46 => intro k hk; interval_cases k <;> cd_simp <;> simp only [gap_text2_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, zero_add, Int.reduceAdd]
  case ensures_47 => intro k hk; interval_cases k <;> cd_simp <;> simp only [gap_text3_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, zero_add, Int.reduceAdd]
  case ensures_48 => intro k hk; interval_cases k <;> cd_simp <;> simp only [gap_tone1_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, zero_add, Int.reduceAdd]
  case ensures_49 => intro k hk; interval_cases k <;> cd_simp <;> simp only [gap_tone2_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, zero_add, Int.reduceAdd]
  case ensures_50 => intro k hk; interval_cases k <;> cd_simp <;> simp only [gap_tone3_eq, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one, zero_add, Int.reduceAdd]
  case ensures_51 => intro k hk hne; interval_cases k <;> cd_simp <;> simp only [hook_row, Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one]
  case ensures_52 => intro k hk; interval_cases k <;> cd_simp
  case ensures_53 => intro k hk; interval_cases k <;> cd_simp <;> simp only [hookText_ne_iff] <;> exact ⟨rfl, rfl⟩
  case ensures_54 => intro k hk; interval_cases k <;> cd_simp
  case ensures_55 => cd_simp
  case ensures_56 => cd_simp
  case ensures_57 => cd_simp; rw [pick_eq statuses _ require_1 hrs.1 hrs.2]
  case ensures_58 => cd_simp; rw [pick_eq statuses _ require_1 hrs.1 hrs.2]
  case ensures_59 => cd_simp
  case ensures_60 => cd_simp
  case ensures_61 => cd_simp
  case ensures_62 => cd_simp
  case ensures_63 => cd_simp
  case ensures_64 => cd_simp
  case ensures_65 => intro i hi; interval_cases i <;> cd_simp <;> simp
  case ensures_66 =>
    intro k hk
    have e1 := hra k hk
    have e2 := hsa k hk
    have e3 := hca k hk
    have e4 := hr.2.1 k (by omega)
    have r8 := require_8 k hk
    have hl := digits_len _ r8.1 r8.2.1
    rw [← r8.2.2] at hl
    have hp7 : k = 7 → redone[k]! = 0 := fun h => h ▸ require_9
    interval_cases k <;> cd_min <;> rw [hookText_not_empty_iff] <;>
      (try simp only [Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one] at e1 e2 e3 e4 hl hp7 ⊢) <;> rw [e1, e3, e4] <;>
      constructor <;> (try exact And.left) <;> intro h <;> (try simp only [natCast_eq] at *) <;> first | exact ⟨h, by omega⟩ | (exfalso; have := hp7 rfl; omega)
  case ensures_67 =>
    intro hsel k hk
    have r := require_12 hsel k hk
    have ef : Pure.flagAt chosen k = false := by
      unfold Pure.flagAt
      rw [if_pos ⟨by omega, by rw [require_5]; omega⟩, Int.toNat_natCast]
      simpa using r
    interval_cases k <;> (try simp only [Nat.cast_ofNat, Nat.cast_zero, Nat.cast_one] at ef) <;> cd_simp <;> simp [ef]
  case ensures_68 =>
    intro hw
    cd_simp
    apply hl.2.1
    have hps := pitchFor_spec width
    have h3 : 5 * pitchFor width + 12 ≤ width ∧ 6 * pitchFor width + 10 ≤ width ∧ 7 * pitchFor width + 6 ≤ width := by
      rcases hps.2.1 with h | h
      · rw [h]; omega
      · exact h
    obtain ⟨hr0, hr7⟩ := hrs
    generalize runStation statuses = r at *
    interval_cases r <;> simp only [msn0, msn1, msn2, msn3, msn4, msn5, msn6, msn7, natCast_eq] <;> omega
