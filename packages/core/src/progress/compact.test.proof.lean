import «compact.test.def»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

/-! The compact line's proof tests, each from the contracts alone: compact.ts's drawing and label, and the contracts of
the rules they name. The lemmas below read those contracts at the values the tests use. -/

theorem p40 : pitchFor 40 = 4 := by have := pitchFor_spec 40; omega
theorem p24 : pitchFor 24 = 2 := by have := pitchFor_spec 24; omega
theorem p20 : pitchFor 20 = 2 := by have := pitchFor_spec 20; omega

theorem md (a : Bool) : lineMarkOf "done" a = (if a then "x" else "✓") := (lineMarkOf_spec "done" a).1 rfl
theorem mn (a : Bool) : lineMarkOf "now" a = (if a then "*" else "●") := (lineMarkOf_spec "now" a).2.1 rfl
theorem mtd (a : Bool) : lineMarkOf "to-do" a = (if a then "o" else "○") := (lineMarkOf_spec "to-do" a).2.2.1 rfl
theorem ms (a : Bool) : lineMarkOf "stopped" a = (if a then "!" else "✗") := (lineMarkOf_spec "stopped" a).2.2.2.1 rfl
theorem lg (r a : Bool) : lineGlyph r a = (if r then if a then "=" else "━" else if a then "-" else "┄") := (lineGlyph_spec r a).1
theorem hg (a : Bool) : hookGlyph a = (if a then "<-x" else "↩×") := (hookGlyph_spec a).1

theorem isNow : isRunAt "now" = true := (isRunAt_spec "now").mpr (Or.inl rfl)

set_option hygiene false in
macro "ix" h:ident : tactic => `(tactic| simp only [Nat.cast_zero, Nat.cast_one, Nat.cast_ofNat, mul_zero, mul_one, add_zero,
  zero_add, Int.reduceMul, Int.reduceAdd, Int.reduceSub] at $h:ident)

set_option hygiene false in
macro "lit" : tactic => `(tactic| simp only [statusAt_spec, countAt_spec, stringAt_spec, flagAt_spec, hookRowAt_spec,
  md, mn, mtd, ms, lg, hg, lineRun_spec, p40, p24, p20, List.size_toArray, List.length_cons, List.length_nil, Nat.cast_ofNat,
  Int.reduceToNat, Int.reduceLE, Int.reduceLT, Int.reduceAdd, Int.reduceMul, Int.reduceSub, Int.reduceNeg, Nat.reduceAdd,
  ge_iff_le, le_refl, true_and, and_true, and_self, ↓reduceIte, List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ])


theorem t57 : tensOf 57 = 5 := by have := tensOf_spec 57 (by decide) (by decide); omega
theorem t42 : tensOf 42 = 4 := by have := tensOf_spec 42 (by decide) (by decide); omega
theorem t99 : tensOf 99 = 9 := by have := tensOf_spec 99 (by decide) (by decide); omega
theorem dig0 : digitsOf 0 = "0" := by rw [(digitsOf_spec 0).1 (by decide) (by decide), digitChar_spec]; decide
theorem dig1 : digitsOf 1 = "1" := by rw [(digitsOf_spec 1).1 (by decide) (by decide), digitChar_spec]; decide
theorem dig99 : digitsOf 99 = "99" := by rw [(digitsOf_spec 99).2 (by decide) (by decide), t99, digitChar_spec, digitChar_spec]; decide

set_option hygiene false in
macro "plain_ok" : tactic => `(tactic| (simp only [plainChar_spec]; decide))

set_option hygiene false in
macro "words_ok" : tactic => `(tactic| (simp only [plainChar_spec]; decide))

set_option hygiene false in
macro "counts_ok" : tactic => `(tactic| (refine ⟨?_, by decide⟩; intro k hk; interval_cases k <;>
  simp only [List.getElem!_toArray, List.getElem!_cons_zero, List.getElem!_cons_succ, dig0, dig1, dig99] <;> decide))

theorem join1 (a : String) : joinAll #[a] = a := by
  have := (joinAll_spec #[a]).2.1 rfl; simpa using this
theorem join2 (a b : String) : joinAll #[a, b] = a ++ ", " ++ b := by
  have h := (joinAll_spec #[a, b]).2.2 (by simp)
  have e : (#[a, b].extract 0 (#[a, b].size - 1)) = #[a] := by simp
  rw [h, e, join1]; simp
theorem words1 (a : String) : wordsIn #[a] = " (" ++ a ++ ")" := by rw [wordsIn_spec, join1]; simp
theorem words2 (a b : String) : wordsIn #[a, b] = " (" ++ (a ++ ", " ++ b) ++ ")" := by rw [wordsIn_spec, join2]; simp

theorem lab30 : (labelFor "reviewers" #["now", "try 2 of 5"] 30 false).tail = " (now, try 2 of 5)" := by
  have h := labelFor_spec "reviewers" #["now", "try 2 of 5"] 30 false (by decide) (by plain_ok) (by plain_ok)
  have l : ("reviewers" : String).length = 9 := by decide
  have l1 : (" (" ++ "now" ++ ")" : String).length = 6 := by decide
  have l2 : (" (" ++ ("now" ++ ", " ++ "try 2 of 5") ++ ")" : String).length = 18 := by decide
  obtain ⟨m, hm, ht, hor⟩ := h.2.2.2 (by rw [l]; decide)
  have hs : (#["now", "try 2 of 5"] : Array String).size = 2 := rfl
  rw [hs] at hm hor
  interval_cases m
  · rw [show (#["now", "try 2 of 5"] : Array String).extract 0 (0 + 1) = #["now"] from by decide, words1, l, l1] at hor; omega
  · rw [show (#["now", "try 2 of 5"] : Array String).extract 0 (1 + 1) = #["now", "try 2 of 5"] from by decide, words2, l, l2] at hor; omega
  · rw [ht, show (#["now", "try 2 of 5"] : Array String).extract 0 2 = #["now", "try 2 of 5"] from by decide, words2]; decide

theorem lab18 : (labelFor "reviewers" #["now", "try 2 of 5"] 18 false).tail = " (now)" := by
  have h := labelFor_spec "reviewers" #["now", "try 2 of 5"] 18 false (by decide) (by plain_ok) (by plain_ok)
  have l : ("reviewers" : String).length = 9 := by decide
  have l1 : (" (" ++ "now" ++ ")" : String).length = 6 := by decide
  have l2 : (" (" ++ ("now" ++ ", " ++ "try 2 of 5") ++ ")" : String).length = 18 := by decide
  have hh := h.2.1 (by rw [l]; decide)
  have hf := h.1
  obtain ⟨m, hm, ht, hor⟩ := h.2.2.2 (by rw [l]; decide)
  have hs : (#["now", "try 2 of 5"] : Array String).size = 2 := rfl
  rw [hs] at hm hor
  interval_cases m
  · rw [show (#["now", "try 2 of 5"] : Array String).extract 0 (0 + 1) = #["now"] from by decide, words1, l, l1] at hor; omega
  · rw [ht, show (#["now", "try 2 of 5"] : Array String).extract 0 1 = #["now"] from by decide, words1]; decide
  · rw [hh, ht, show (#["now", "try 2 of 5"] : Array String).extract 0 2 = #["now", "try 2 of 5"] from by decide, words2, l, l2] at hf; omega

theorem labIntent : (labelFor "intent" #["now"] 12 false).tail = " (now)" := by
  have h := labelFor_spec "intent" #["now"] 12 false (by decide) (by plain_ok) (by plain_ok)
  have l : ("intent" : String).length = 6 := by decide
  have l1 : (" (" ++ "now" ++ ")" : String).length = 6 := by decide
  obtain ⟨m, hm, ht, hor⟩ := h.2.2.2 (by rw [l]; decide)
  have hs : (#["now"] : Array String).size = 1 := rfl
  rw [hs] at hm hor
  interval_cases m
  · rw [show (#["now"] : Array String).extract 0 (0 + 1) = #["now"] from by decide, words1, l, l1] at hor; omega
  · rw [ht, show (#["now"] : Array String).extract 0 1 = #["now"] from by decide, words1]; decide

theorem labIntent38 : (labelFor "intent" #["now"] 38 false).tail = " (now)" := by
  have h := labelFor_spec "intent" #["now"] 38 false (by decide) (by plain_ok) (by plain_ok)
  have l : ("intent" : String).length = 6 := by decide
  have l1 : (" (" ++ "now" ++ ")" : String).length = 6 := by decide
  obtain ⟨m, hm, ht, hor⟩ := h.2.2.2 (by rw [l]; decide)
  have hs : (#["now"] : Array String).size = 1 := rfl
  rw [hs] at hm hor
  interval_cases m
  · rw [show (#["now"] : Array String).extract 0 (0 + 1) = #["now"] from by decide, words1, l, l1] at hor; omega
  · rw [ht, show (#["now"] : Array String).extract 0 1 = #["now"] from by decide, words1]; decide

theorem labCut : (labelFor "security" #["stopped"] 6 false).head = "secur…" := by
  have h := labelFor_spec "security" #["stopped"] 6 false (by decide) (by plain_ok) (by plain_ok)
  have l : ("security" : String).length = 8 := by decide
  rw [(h.2.2.1 (by rw [l]; decide)).2, (cutMark_spec false).1]; decide

theorem labShip : (labelFor "ship" #["done"] 10 false).head = "ship" := by
  have h := labelFor_spec "ship" #["done"] 10 false (by decide) (by plain_ok) (by plain_ok)
  exact h.2.1 (by decide)

theorem msn2 : milestoneShortName 2 = "reviewers" := by rw [milestoneShortName_spec]; decide
theorem msn6 : milestoneShortName 6 = "security" := by rw [milestoneShortName_spec]; decide
theorem msn7 : milestoneShortName 7 = "ship" := by rw [milestoneShortName_spec]; decide
theorem stage2 : stageOf 2 = 0 := by rw [stageOf_spec]; decide

theorem pickA2 : pickWords #[#["done"], #["done", "redone ×1"], #["now", "try 2 of 5"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"]] 2 = #["now", "try 2 of 5"] := by
  rw [pickWords_spec _ 2 (by decide) (by decide) (by decide)]; decide
theorem pickS6 : pickWords #[#["done"], #["done"], #["done"], #["done"], #["done"], #["done"], #["stopped"], #["to do"]] 6 = #["stopped"] := by
  rw [pickWords_spec _ 6 (by decide) (by decide) (by decide)]; decide
theorem pickD7 : pickWords #[#["done"], #["done"], #["done"], #["done"], #["done"], #["done"], #["done"], #["done"]] 7 = #["done"] := by
  rw [pickWords_spec _ 7 (by decide) (by decide) (by decide)]; decide

theorem ship20 : (stagesShown 2 20 0).ship = false := by
  have h := stagesShown_spec 2 20 0 (by decide) (by decide)
  have hp := (h.2.2.2.2.2.2.2.2.1 rfl).mpr (by decide)
  have hs := h.2.2.2.2.2.2.2.2.2.2 (by decide)
  cases e : (stagesShown 2 20 0).ship
  · rfl
  · rw [e] at hs; have := hs.mp rfl; simp [hp] at this
theorem ship40 : (stagesShown 4 40 0).ship = true := by
  have h := stagesShown_spec 4 40 0 (by decide) (by decide)
  exact (h.2.2.2.2.2.2.2.2.2.2 (by decide)).mpr ⟨by decide, Or.inr (by decide)⟩

theorem rI : runStation #["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"] = 0 := by
  have h := runStation_spec #["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"]
  obtain ⟨⟨h0, -⟩, h3, -, -⟩ := h
  obtain ⟨hlt, hnow, hbef⟩ := h3 ⟨0, by decide, by decide⟩
  have hle : runStation #["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"] ≤ 0 := by
    by_contra hc; exact absurd (hbef 0 (by omega)) (by decide)
  omega
theorem msn0 : milestoneShortName 0 = "intent" := by rw [milestoneShortName_spec]; decide
theorem pickI0 : pickWords #[#["now"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"]] 0 = #["now"] := by
  rw [pickWords_spec _ 0 (by decide) (by decide) (by decide)]; decide

theorem rA : runStation #["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"] = 2 := by
  have h := runStation_spec #["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"]
  obtain ⟨⟨h0, -⟩, h3, -, -⟩ := h
  obtain ⟨hlt, hnow, hbef⟩ := h3 ⟨2, by decide, by decide⟩
  have hle : runStation #["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"] ≤ 2 := by
    by_contra hc; exact absurd (hbef 2 (by omega)) (by decide)
  generalize hr : runStation #["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"] = r at *
  interval_cases r <;> first | rfl | (revert hnow; decide)
theorem rS : runStation #["done", "done", "done", "done", "done", "done", "stopped", "to-do"] = 6 := by
  have h := runStation_spec #["done", "done", "done", "done", "done", "done", "stopped", "to-do"]
  obtain ⟨⟨h0, -⟩, h3, -, -⟩ := h
  obtain ⟨hlt, hnow, hbef⟩ := h3 ⟨6, by decide, by decide⟩
  have hle : runStation #["done", "done", "done", "done", "done", "done", "stopped", "to-do"] ≤ 6 := by
    by_contra hc; exact absurd (hbef 6 (by omega)) (by decide)
  generalize hr : runStation #["done", "done", "done", "done", "done", "done", "stopped", "to-do"] = r at *
  interval_cases r <;> first | rfl | (revert hnow; decide)
theorem rD : runStation #["done", "done", "done", "done", "done", "done", "done", "done"] = 7 := by
  have h := runStation_spec #["done", "done", "done", "done", "done", "done", "done", "done"]
  obtain ⟨⟨h0, -⟩, -, h4, -⟩ := h
  obtain ⟨hlt, hdone, haft⟩ := h4 (by decide) ⟨0, by decide, by decide⟩
  have hge : 7 ≤ runStation #["done", "done", "done", "done", "done", "done", "done", "done"] := by
    by_contra hc; exact absurd (haft 7 (by omega) (by decide)) (by decide)
  simp only [List.size_toArray, List.length_cons, List.length_nil] at hlt
  omega

theorem hA : hookRowCount (hookRows #[0, 1, 0, 0, 0, 0, 0, 0] #["0", "1", "0", "0", "0", "0", "0", "0"] 4 40) = 1 := by
  obtain ⟨hs, hge, hb, -, hlow⟩ := hookRows_spec #[0, 1, 0, 0, 0, 0, 0, 0] #["0", "1", "0", "0", "0", "0", "0", "0"] 4 40 rfl
  generalize hH : hookRows #[0, 1, 0, 0, 0, 0, 0, 0] #["0", "1", "0", "0", "0", "0", "0", "0"] 4 40 = H at *
  have neg : ∀ i < 8, i ≠ 1 → H[i]! < 0 := by
    intro i hi hne; by_contra hc
    have := (hge i (by simpa using hi)).mp (by omega)
    revert this; interval_cases i <;> first | (exact absurd rfl hne) | decide
  have h1 : H[1]! = 0 := by
    have g := (hge 1 (by decide)).mpr (by decide)
    have b := (hb 1 (by decide)).2
    by_contra hc
    obtain ⟨a, ha, e, -⟩ := hlow 1 0 (by decide) (by simp at b; omega)
    have : a = 0 := by omega
    subst this; have := neg 0 (by decide) (by decide); omega
  obtain ⟨c0, call, cex⟩ := hookRowCount_spec H
  have c1 := call 1 (by rw [hs]; decide)
  rcases cex with c | ⟨i, hi, e⟩
  · omega
  · rw [hs] at hi
    by_cases hi1 : i = 1
    · subst hi1; omega
    · have := neg i (by simpa using hi) hi1; omega

theorem hZ : hookRowCount (hookRows #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"] 4 40) = 0 := by
  obtain ⟨hs, hge, hb, -, -⟩ := hookRows_spec #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"] 4 40 rfl
  generalize hookRows #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"] 4 40 = H at *
  have neg : ∀ i < 8, H[i]! < 0 := by
    intro i hi; by_contra hc
    have := (hge i (by simpa using hi)).mp (by omega)
    revert this; interval_cases i <;> decide
  obtain ⟨c0, -, cex⟩ := hookRowCount_spec H
  rcases cex with c | ⟨i, hi, e⟩
  · exact c
  · rw [hs] at hi; have := neg i (by simpa using hi); omega

theorem hT : (hookRows #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20)[1]! = 1 ∧ hookRowCount (hookRows #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20) = 2 := by
  obtain ⟨hs, hge, hb, hov, -⟩ := hookRows_spec #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20 rfl
  generalize hookRows #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20 = H at *
  have neg : ∀ i < 8, 2 ≤ i → H[i]! < 0 := by
    intro i hi h2; by_contra hc
    have := (hge i (by simpa using hi)).mp (by omega)
    revert this; interval_cases i <;> first | omega | decide
  have h0 : H[0]! = 0 := by
    have g := (hge 0 (by decide)).mpr (by decide); have b := (hb 0 (by decide)).2; simp at b; omega
  have h1 : H[1]! = 1 := by
    have g := (hge 1 (by decide)).mpr (by decide); have b := (hb 1 (by decide)).2
    by_contra hc
    have := hov 0 1 (by decide) (by decide) (by omega) (by simp at b; omega)
    revert this; decide
  refine ⟨h1, ?_⟩
  obtain ⟨c0, call, cex⟩ := hookRowCount_spec H
  have c1 := call 1 (by rw [hs]; decide)
  rcases cex with c | ⟨i, hi, e⟩
  · omega
  · rw [hs] at hi
    by_cases hi2 : 2 ≤ i
    · have := neg i (by simpa using hi) hi2; omega
    · interval_cases i <;> omega
theorem hTc : hookRowCount (hookRows #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20) = 2 := hT.2
theorem hTat : hookRowAt (hookRows #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20) 1 = 1 := by
  obtain ⟨hs, -⟩ := hookRows_spec #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"] 2 20 rfl
  rw [hookRowAt_spec]; simp only [hs]; simpa using hT.1

private theorem readPastEndResult : Pure.spotReadPastEnd = true := by
  simp only [Pure.spotReadPastEnd]
  simp only [decide_eq_true_eq]
  refine ⟨by rw [statusAt_spec]; decide, by rw [countAt_spec]; decide, by rw [stringAt_spec]; decide,
    by rw [flagAt_spec]; decide, by rw [hookRowAt_spec]; decide, (pieceAt_spec #[] 0).2 (by decide),
    by rw [pickWords_spec _ 2 (by decide) (by decide) (by decide)]; decide⟩

prove_correct spotReadPastEnd by
  velvet_vcgen [spotReadPastEnd]
  exact readPastEndResult

private theorem tensResult : Pure.spotTens = "5" := by
  simp only [Pure.spotTens]
  rw [t57, digitChar_spec]; decide

prove_correct spotTens by
  velvet_vcgen [spotTens]
  exact tensResult

private theorem digitsResult : Pure.spotDigits = "42" := by
  simp only [Pure.spotDigits]
  rw [(digitsOf_spec 42).2 (by decide) (by decide), t42, digitChar_spec, digitChar_spec]; decide

prove_correct spotDigits by
  velvet_vcgen [spotDigits]
  exact digitsResult

private theorem plainTextResult : Pure.spotPlainText = true := by
  simp only [Pure.spotPlainText]
  simp only [decide_eq_true_eq, plainChar_spec]; decide

prove_correct spotPlainText by
  velvet_vcgen [spotPlainText]
  exact plainTextResult

private theorem statusWordResult : Pure.spotStatusWord = "to do" := by
  simp only [Pure.spotStatusWord]
  rw [statusWord_spec]; decide

prove_correct spotStatusWord by
  velvet_vcgen [spotStatusWord]
  exact statusWordResult

private theorem joinWordsResult : Pure.spotJoinWords = "now, try 2 of 5" := by
  simp only [Pure.spotJoinWords]
  rw [join2]; decide

prove_correct spotJoinWords by
  velvet_vcgen [spotJoinWords]
  exact joinWordsResult

private theorem wordsInParenthesesResult : Pure.spotWordsInParentheses = " (now)" := by
  simp only [Pure.spotWordsInParentheses]
  rw [words1]; decide

prove_correct spotWordsInParentheses by
  velvet_vcgen [spotWordsInParentheses]
  exact wordsInParenthesesResult

private theorem cutMarkAsciiResult : Pure.spotCutMarkAscii = "." := by
  simp only [Pure.spotCutMarkAscii]
  rw [(cutMark_spec true).1]; decide

prove_correct spotCutMarkAscii by
  velvet_vcgen [spotCutMarkAscii]
  exact cutMarkAsciiResult

prove_correct spotLabelKeepsWords by
  velvet_vcgen [spotLabelKeepsWords]
  exact lab30

prove_correct spotLabelDropsWords by
  velvet_vcgen [spotLabelDropsWords]
  exact lab18

prove_correct spotLabelCut by
  velvet_vcgen [spotLabelCut]
  exact labCut

prove_correct spotLabelExactFit by
  velvet_vcgen [spotLabelExactFit]
  exact labIntent

private theorem glyphsResult : Pure.spotGlyphs = "!━-<-x┄┄" := by
  simp only [Pure.spotGlyphs]
  rw [(lineMarkOf_spec "stopped" true).2.2.2.1 rfl, (lineGlyph_spec true false).1, (lineGlyph_spec false true).1,
    (hookGlyph_spec true).1, lineRun_spec]
  decide

prove_correct spotGlyphs by
  velvet_vcgen [spotGlyphs]
  exact glyphsResult

private theorem stateALayoutResult : Pure.spotStateALayout = true := by
  simp only [Pure.spotStateALayout]
  simp only [decide_eq_true_eq]
  exact ⟨p40, rA, stage2, isNow, msn2, hA, ship40⟩

prove_correct spotStateALayout by
  velvet_vcgen [spotStateALayout]
  exact stateALayoutResult

private theorem And.drop8 {a b c d e f g h rest : Prop}
    (p : a ∧ b ∧ c ∧ d ∧ e ∧ f ∧ g ∧ h ∧ rest) : rest := p.2.2.2.2.2.2.2.2

private theorem And.drop16 {a b c d e f g h i j k l m n o p rest : Prop}
    (proof : a ∧ b ∧ c ∧ d ∧ e ∧ f ∧ g ∧ h ∧ i ∧ j ∧ k ∧ l ∧ m ∧ n ∧ o ∧ p ∧ rest) : rest :=
  proof.drop8.drop8

private abbrev reviewersStatuses := #["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"]
private abbrev reviewersWords :=
  #[#["done"], #["done", "redone ×1"], #["now", "try 2 of 5"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"]]
private abbrev noChosenHook := #[false, false, false, false, false, false, false, false]

private abbrev reviewersDrawing (width selected : Int) (ascii colour : Bool) (hw : width ≥ 20) :=
  compactDrawing_spec reviewersStatuses
    #[0, 1, 0, 0, 0, 0, 0, 0] #["0", "1", "0", "0", "0", "0", "0", "0"]
    reviewersWords selected noChosenHook width ascii colour
    (by decide) hw (by decide) (by counts_ok) (by words_ok) (by simp only [statusWord_spec]; decide)
    (fun _ => by decide)

private abbrev stateA := reviewersDrawing 40 (-1) false true (by decide)

private abbrev stoppedDrawing (width : Int) (hw : width ≥ 20) :=
  compactDrawing_spec #["done", "done", "done", "done", "done", "done", "stopped", "to-do"]
    #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"]
    #[#["done"], #["done"], #["done"], #["done"], #["done"], #["done"], #["stopped"], #["to do"]]
    (-1) noChosenHook width false true
    (by decide) hw (by decide) (by counts_ok) (by words_ok) (by simp only [statusWord_spec]; decide)
    (by decide)

private abbrev chosenDrawing (colour : Bool) :=
  compactDrawing_spec reviewersStatuses
    #[0, 1, 0, 0, 0, 0, 0, 0] #["0", "1", "0", "0", "0", "0", "0", "0"]
    reviewersWords (-1) #[false, true, false, false, false, false, false, false] 40 false colour
    (by decide) (by decide) (by decide) (by counts_ok) (by words_ok)
    (by simp only [statusWord_spec]; decide) (by decide)

private abbrev stackedDrawing :=
  compactDrawing_spec reviewersStatuses
    #[1, 1, 0, 0, 0, 0, 0, 0] #["1", "1", "0", "0", "0", "0", "0", "0"]
    reviewersWords (-1) noChosenHook 20 false true
    (by decide) (by decide) (by decide) (by counts_ok) (by words_ok)
    (by simp only [statusWord_spec]; decide) (by decide)

private abbrev noHooksDrawing :=
  compactDrawing_spec reviewersStatuses
    #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"]
    reviewersWords (-1) noChosenHook 40 false true
    (by decide) (by decide) (by decide) (by counts_ok) (by words_ok)
    (by simp only [statusWord_spec]; decide) (by decide)

private abbrev finishedDrawing :=
  compactDrawing_spec #["done", "done", "done", "done", "done", "done", "done", "done"]
    #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"]
    #[#["done"], #["done"], #["done"], #["done"], #["done"], #["done"], #["done"], #["done"]]
    (-1) noChosenHook 40 false true
    (by decide) (by decide) (by decide) (by counts_ok) (by words_ok)
    (by simp only [statusWord_spec]; decide) (by decide)

private abbrev hook99Drawing :=
  compactDrawing_spec reviewersStatuses
    #[0, 0, 0, 0, 0, 0, 99, 0] #["0", "0", "0", "0", "0", "0", "99", "0"]
    reviewersWords (-1) noChosenHook 20 false true
    (by decide) (by decide) (by decide) (by counts_ok) (by words_ok)
    (by simp only [statusWord_spec]; decide) (by decide)

private abbrev intentDrawing :=
  compactDrawing_spec #["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"]
    #[0, 0, 0, 0, 0, 0, 0, 0] #["0", "0", "0", "0", "0", "0", "0", "0"]
    #[#["now"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"], #["to do"]]
    (-1) noChosenHook 40 false true
    (by decide) (by decide) (by decide) (by counts_ok) (by words_ok)
    (by simp only [statusWord_spec]; decide) (by decide)

private theorem doneMarkResult : Pure.spotDoneMark = "✓" := by
  simp only [Pure.spotDoneMark]
  have c := (stateA.2.2.1 0 (by decide)).2
  ix c; rw [c]; lit; try decide

prove_correct spotDoneMark by
  velvet_vcgen [spotDoneMark]
  exact doneMarkResult

private theorem nowMarkAsciiResult : Pure.spotNowMarkAscii = "*" := by
  simp only [Pure.spotNowMarkAscii]
  have h := reviewersDrawing 40 (-1) true true (by decide)
  have c := (h.2.2.1 2 (by decide)).2
  ix c; rw [c]; lit; try decide

prove_correct spotNowMarkAscii by
  velvet_vcgen [spotNowMarkAscii]
  exact nowMarkAsciiResult

private theorem toDoMarkResult : Pure.spotToDoMark = "○" := by
  simp only [Pure.spotToDoMark]
  have c := (stateA.2.2.1 3 (by decide)).2
  ix c; rw [c]; lit; try decide

prove_correct spotToDoMark by
  velvet_vcgen [spotToDoMark]
  exact toDoMarkResult

private theorem stoppedMarkResult : Pure.spotStoppedMark = "✗" := by
  simp only [Pure.spotStoppedMark]
  have h := stoppedDrawing 40 (by decide)
  have c := (h.2.2.1 6 (by decide)).2
  ix c; rw [c]; lit; try decide

prove_correct spotStoppedMark by
  velvet_vcgen [spotStoppedMark]
  exact stoppedMarkResult

private theorem solidGapResult : Pure.spotSolidGap = "━" := by
  simp only [Pure.spotSolidGap]
  have c := stateA.drop16.drop16.2.2.2.2.1 0 (by decide)
  ix c; rw [c]; lit; try decide

prove_correct spotSolidGap by
  velvet_vcgen [spotSolidGap]
  exact solidGapResult

private theorem dottedGapResult : Pure.spotDottedGap = "┄" := by
  simp only [Pure.spotDottedGap]
  have c := stateA.drop16.drop16.2.2.2.2.1 2 (by decide)
  ix c; rw [c]; lit; try decide

prove_correct spotDottedGap by
  velvet_vcgen [spotDottedGap]
  exact dottedGapResult

private theorem gapMiddleResult : Pure.spotGapMiddle = "━" := by
  simp only [Pure.spotGapMiddle]
  have c := stateA.drop16.drop16.2.2.2.2.2.1 0 (by decide)
  ix c; rw [c]; lit; try decide

prove_correct spotGapMiddle by
  velvet_vcgen [spotGapMiddle]
  exact gapMiddleResult

private theorem selectedBracketsResult : Pure.spotSelectedBrackets = "[]" := by
  simp only [Pure.spotSelectedBrackets]
  have h := reviewersDrawing 40 2 false false (by decide)
  have gaps := h.drop16.drop16.2.2.2.2
  have c1 := gaps.2.2.1 1 (by decide)
  have c2 := gaps.1 2 (by decide)
  ix c1; ix c2; rw [c1, c2]; lit; try decide

prove_correct spotSelectedBrackets by
  velvet_vcgen [spotSelectedBrackets]
  exact selectedBracketsResult

private theorem hookTextResult : Pure.spotHookText = "↩×1" := by
  simp only [Pure.spotHookText]
  have hx := stateA.drop16.1 1 (by decide)
  ix hx; have hne := hx.mpr (by lit; try decide)
  have c := stateA.drop16.2.1 1 (by decide)
  ix c; rw [(c hne).1]; lit; try decide

prove_correct spotHookText by
  velvet_vcgen [spotHookText]
  exact hookTextResult

private theorem hookColumnResult : Pure.spotHookColumn = 6 := by
  simp only [Pure.spotHookColumn]
  have c := (stateA.drop16.2.2.2.2.2.2.1 1 (by decide)).2
  ix c; rw [c, p40]; decide

prove_correct spotHookColumn by
  velvet_vcgen [spotHookColumn]
  exact hookColumnResult

private theorem noHookIntentResult : Pure.spotNoHookIntent = "" := by
  simp only [Pure.spotNoHookIntent]
  have hx := stateA.drop16.1 0 (by decide); ix hx
  by_contra hne; have h := hx.mp hne; revert h; lit; try decide

prove_correct spotNoHookIntent by
  velvet_vcgen [spotNoHookIntent]
  exact noHookIntentResult

private theorem hooksStackResult : Pure.spotHooksStack = 0 := by
  simp only [Pure.spotHooksStack]
  have hx := stackedDrawing.drop16.1 1 (by decide)
  ix hx; have hne := hx.mpr (by lit; try decide)
  have c := stackedDrawing.drop16.drop16.drop8.2.2.1 1 (by decide)
  ix c
  rw [c hne, stackedDrawing.drop16.drop16.1, p20, hTc, hTat]
  decide

prove_correct spotHooksStack by
  velvet_vcgen [spotHooksStack]
  exact hooksStackResult

private theorem chosenHookToneResult : Pure.spotChosenHookTone = "selected" := by
  simp only [Pure.spotChosenHookTone]
  have h := chosenDrawing true
  have c := (h.drop16.drop16.drop8.2.2.2.2.2.1 1 (by decide)).2.2
  ix c; rw [c]; lit; try decide

prove_correct spotChosenHookTone by
  velvet_vcgen [spotChosenHookTone]
  exact chosenHookToneResult

private theorem chosenHookBracketsResult : Pure.spotChosenHookBrackets = "[]" := by
  simp only [Pure.spotChosenHookBrackets]
  have h := chosenDrawing false
  have hx := h.drop16.1 1 (by decide)
  ix hx; have hne := hx.mpr (by lit; try decide)
  have c := h.drop16.drop16.drop8.2.2.2.2.1 1 (by decide); ix c
  rw [c.1, c.2, ite_eq_left ⟨by decide, by rw [flagAt_spec]; decide, hne⟩,
    ite_eq_left ⟨by decide, by rw [flagAt_spec]; decide, hne⟩]
  decide

prove_correct spotChosenHookBrackets by
  velvet_vcgen [spotChosenHookBrackets]
  exact chosenHookBracketsResult

private theorem noHooksNoRowsResult : Pure.spotNoHooksNoRows = 3 := by
  simp only [Pure.spotNoHooksNoRows]
  rw [noHooksDrawing.1.2, noHooksDrawing.drop16.drop16.1, p40, hZ]; decide

prove_correct spotNoHooksNoRows by
  velvet_vcgen [spotNoHooksNoRows]
  exact noHooksNoRowsResult

private theorem labelWordsResult : Pure.spotLabelWords = " (now, try 2 of 5)" := by
  simp only [Pure.spotLabelWords]
  rw [stateA.drop16.drop16.drop8.2.2.2.2.2.2.2.1, rA, p40]
  simp only [Int.reduceMul, Int.reduceAdd, Int.reduceSub, msn2, pickA2]
  exact lab30

prove_correct spotLabelWords by
  velvet_vcgen [spotLabelWords]
  exact labelWordsResult

private theorem labelWordsDroppedResult : Pure.spotLabelWordsDropped = " (now)" := by
  simp only [Pure.spotLabelWordsDropped]
  have h := reviewersDrawing 24 (-1) false true (by decide)
  rw [h.drop16.drop16.drop8.2.2.2.2.2.2.2.1, rA, p24]
  simp only [Int.reduceMul, Int.reduceAdd, Int.reduceSub, msn2, pickA2]
  exact lab18

prove_correct spotLabelWordsDropped by
  velvet_vcgen [spotLabelWordsDropped]
  exact labelWordsDroppedResult

private theorem labelCutAtEdgeResult : Pure.spotLabelCutAtEdge = "secur…" := by
  simp only [Pure.spotLabelCutAtEdge]
  have h := stoppedDrawing 20 (by decide)
  rw [h.drop16.drop16.drop8.2.2.2.2.2.2.1, rS, p20]
  simp only [Int.reduceMul, Int.reduceAdd, Int.reduceSub, msn6, pickS6]
  exact labCut

prove_correct spotLabelCutAtEdge by
  velvet_vcgen [spotLabelCutAtEdge]
  exact labelCutAtEdgeResult

private theorem finishedLabelResult : Pure.spotFinishedLabel = "ship" := by
  simp only [Pure.spotFinishedLabel]
  rw [finishedDrawing.drop16.drop16.drop8.2.2.2.2.2.2.1, rD, p40]
  simp only [Int.reduceMul, Int.reduceAdd, Int.reduceSub, msn7, pickD7]
  exact labShip

prove_correct spotFinishedLabel by
  velvet_vcgen [spotFinishedLabel]
  exact finishedLabelResult

private theorem shipLeftOutResult : Pure.spotShipLeftOut = "" := by
  simp only [Pure.spotShipLeftOut]
  have h := reviewersDrawing 20 (-1) false true (by decide)
  rw [h.drop16.drop16.drop16.2.2.2.2.1.1, p20, rA, stage2, ship20]; decide

prove_correct spotShipLeftOut by
  velvet_vcgen [spotShipLeftOut]
  exact shipLeftOutResult

private theorem strongStageResult : Pure.spotStrongStage = "strong" := by
  simp only [Pure.spotStrongStage]
  have c := stateA.drop16.drop16.drop16.2.2.2.2.2.1 0 (by decide)
  ix c; rw [c, rA, stage2]; decide

prove_correct spotStrongStage by
  velvet_vcgen [spotStrongStage]
  exact strongStageResult

private theorem nothingSelectedResult : Pure.spotNothingSelected = "now" := by
  simp only [Pure.spotNothingSelected]
  have c := stateA.drop16.drop16.2.2.2.1 2 (by decide)
  ix c; rw [c]; lit; try decide

prove_correct spotNothingSelected by
  velvet_vcgen [spotNothingSelected]
  exact nothingSelectedResult

private theorem selectedMarkToneResult : Pure.spotSelectedMarkTone = "selected" := by
  simp only [Pure.spotSelectedMarkTone]
  have h := reviewersDrawing 40 2 false true (by decide)
  have c := h.drop16.drop16.2.2.2.1 2 (by decide)
  ix c; rw [c]; lit; try decide

prove_correct spotSelectedMarkTone by
  velvet_vcgen [spotSelectedMarkTone]
  exact selectedMarkToneResult

private theorem hook99Result : Pure.spotHook99 = "↩×99" := by
  simp only [Pure.spotHook99]
  have hx := hook99Drawing.drop16.drop16.drop16.2.2.2.2.2.2.1 6 (by decide)
  ix hx; have hne := hx.mpr (by rw [countAt_spec]; decide)
  have c := hook99Drawing.drop16.2.1 6 (by decide)
  ix c; rw [(c hne).1, (hookGlyph_spec false).1, stringAt_spec]; decide

prove_correct spotHook99 by
  velvet_vcgen [spotHook99]
  exact hook99Result

private theorem finishedStageResult : Pure.spotFinishedStage = "strong" := by
  simp only [Pure.spotFinishedStage]
  have c := finishedDrawing.drop16.drop16.drop16.2.2.2.2.2.1 2 (by decide)
  ix c; rw [c, rD, stageOf_spec]; decide

prove_correct spotFinishedStage by
  velvet_vcgen [spotFinishedStage]
  exact finishedStageResult

private theorem wholeNameAt22Result : Pure.spotWholeNameAt22 = "security" := by
  simp only [Pure.spotWholeNameAt22]
  have h := stoppedDrawing 22 (by decide)
  rw [h.drop16.drop16.drop16.drop8 (by decide), rS, msn6]

prove_correct spotWholeNameAt22 by
  velvet_vcgen [spotWholeNameAt22]
  exact wholeNameAt22Result

private theorem stationSelectedNoHookResult : Pure.spotStationSelectedNoHook = "done" := by
  simp only [Pure.spotStationSelectedNoHook]
  have h := reviewersDrawing 40 1 false true (by decide)
  have c := (h.drop16.drop16.drop8.2.2.2.2.2.1 1 (by decide)).2.2
  ix c; rw [c]; lit; try decide

prove_correct spotStationSelectedNoHook by
  velvet_vcgen [spotStationSelectedNoHook]
  exact stationSelectedNoHookResult

private theorem runAtIntentResult : Pure.spotRunAtIntent = " (now)" := by
  simp only [Pure.spotRunAtIntent]
  rw [intentDrawing.drop16.drop16.drop8.2.2.2.2.2.2.2.1, rI, p40]
  simp only [Int.reduceMul, Int.reduceAdd, Int.reduceSub, msn0, pickI0]
  exact labIntent38

prove_correct spotRunAtIntent by
  velvet_vcgen [spotRunAtIntent]
  exact runAtIntentResult

private theorem labelToneResult : Pure.spotLabelTone = "strong" := by
  simp only [Pure.spotLabelTone]
  rw [stateA.drop16.drop16.drop16.1, rA]; lit; try decide

prove_correct spotLabelTone by
  velvet_vcgen [spotLabelTone]
  exact labelToneResult
