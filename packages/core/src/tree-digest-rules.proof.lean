import «tree-digest-rules.def»
import «tree-digest-rules.spec»

set_option velvet.semantics.termination "total"

open TreeDigestRules

prove_correct isHexDigit by
  velvet_vcgen [isHexDigit] with finish

prove_correct hasNoLineBreakFrom by
  velvet_vcgen [hasNoLineBreakFrom] with finish

prove_correct isHexFrom by
  velvet_vcgen [isHexFrom] with finish

prove_correct isWritable by
  velvet_vcgen [isWritable] with finish

prove_correct checkWritable by
  velvet_vcgen [checkWritable] with (expose_names; try finish)
  · -- Both loops are done: each flag is its check from the start.
    rw [noBreak_done entry.path i (by omega)] at invariant_2
    rw [hex_done entry.digest j (by omega)] at invariant_4
    have h1 : Pure.hasNoLineBreakFrom entry.path 0 = lineFree := by
      cases hp : Pure.hasNoLineBreakFrom entry.path 0 <;> cases lineFree <;> simp_all
    have h2 : Pure.isHexFrom entry.digest 0 = hex := by
      cases hp : Pure.isHexFrom entry.digest 0 <;> cases hex <;> simp_all
    unfold Pure.isWritable
    rw [h1, h2]
    cases entry.isFile <;> simp
  · -- Not a hex digit: the check from the start is refused.
    have hd : Pure.isHexDigit (JSString.slice entry.digest (↑j) (↑j + 1)) = false := by
      rw [← ensures_1]; simpa using if_cond
    rw [invariant_4, hex_at _ _ h_loop hd]
    simp
  · -- A hex digit: the check goes on.
    have hd : Pure.isHexDigit (JSString.slice entry.digest (↑j) (↑j + 1)) = true := by
      rw [← ensures_1]; simpa using if_cond
    rw [invariant_4, hex_skip _ _ h_loop hd]
  · -- A line break: the check from the start is refused.
    rw [invariant_2, noBreak_at _ _ h_loop if_cond]
    simp
  · -- Any other character: the check goes on.
    rw [invariant_2, noBreak_skip _ _ h_loop if_cond]

prove_correct entryLine by
  velvet_vcgen [entryLine] with finish

prove_correct linesFrom by
  velvet_vcgen [linesFrom] with finish

prove_correct treeText by
  velvet_vcgen [treeText] with (expose_names; try finish)
  · -- The text starts empty, with every line still to come.
    simp
  · -- The loop has written every line.
    intro _
    rw [lines_end entries i (by omega), String.append_empty] at invariant_3
    exact invariant_3
  · -- The text it accepted is one only its own entries write.
    intro _ other hother heq
    rw [lines_end entries i (by omega), String.append_empty] at invariant_3
    have hok : ok = true := by simpa using if_cond
    have hi : i = entries.size := by omega
    have hentries : ∀ k < entries.size, Pure.isWritable entries[k]! = true := by
      intro k hk; exact invariant_2.mp hok k (by omega)
    obtain ⟨hsize, hfields⟩ := lines_inj entries other.entries hentries hother entries.size 0 (by omega)
      (by rw [heq, invariant_3])
    refine ⟨by omega, fun k hk => ?_⟩
    obtain ⟨h1, h2, h3⟩ := hfields k (Nat.zero_le k) hk
    exact ⟨h1.symm, h2.symm, h3.symm⟩
  all_goals
    -- Each step adds the next line to the text.
    rw [← invariant_3, ensures_1_1, Pure.linesFrom.eq_1 entries i]
    simp only [show ¬ i ≥ entries.size from by omega, ↓reduceIte, String.append_assoc]

prove_correct spotFileLine by
  velvet_vcgen [spotFileLine] with (expose_names; try finish)
  unfold Pure.spotFileLine Pure.entryLine
  decide

prove_correct spotOtherLine by
  velvet_vcgen [spotOtherLine] with (expose_names; try finish)
  unfold Pure.spotOtherLine Pure.entryLine
  decide

prove_correct spotInOrder by
  velvet_vcgen [spotInOrder] with (expose_names; try finish)
  · exact ensures_1.mpr (by simp only [isWritable_eq]; decide)
  · rw [ensures_2 (ensures_1.mpr (by simp only [isWritable_eq]; decide)),
      Pure.linesFrom.eq_1, Pure.linesFrom.eq_1, Pure.linesFrom.eq_1]
    decide

prove_correct spotFileAccepted by
  velvet_vcgen [spotFileAccepted] with (expose_names; try finish)
  · exact ensures_1.mpr (by simp only [isWritable_eq]; decide)
  · rw [ensures_2 (ensures_1.mpr (by simp only [isWritable_eq]; decide)), Pure.linesFrom.eq_1, Pure.linesFrom.eq_1]
    decide

prove_correct spotLineBreak by
  velvet_vcgen [spotLineBreak] with (expose_names; try finish)
  · intro hok
    have := (ensures_1.mp hok) 0 (by decide)
    revert this
    simp only [isWritable_eq]
    decide
  · apply ensures_3
    intro hok
    have := (ensures_1.mp hok) 0 (by decide)
    revert this
    simp only [isWritable_eq]
    decide

prove_correct spotUpperHex by
  velvet_vcgen [spotUpperHex] with (expose_names; try finish)
  · intro hok
    have := (ensures_1.mp hok) 0 (by decide)
    revert this
    simp only [isWritable_eq]
    decide

prove_correct spotShortDigest by
  velvet_vcgen [spotShortDigest] with (expose_names; try finish)
  · intro hok
    have := (ensures_1.mp hok) 0 (by decide)
    revert this
    simp only [isWritable_eq]
    decide

prove_correct spotOtherWithDigest by
  velvet_vcgen [spotOtherWithDigest] with (expose_names; try finish)
  · intro hok
    have := (ensures_1.mp hok) 0 (by decide)
    revert this
    simp only [isWritable_eq]
    decide

prove_correct spotSameTextSameList by
  velvet_vcgen [spotSameTextSameList] with (expose_names; try finish)
  all_goals
    -- The list given is accepted, so any accepted list with its text is it, entry by entry.
    have hok : a.ok = true := ensures_1.mpr (by simp only [isWritable_eq]; decide)
    obtain ⟨hsize, hfields⟩ := ensures_4 hok other require_1 (by
      rw [require_2, ensures_2 hok, Pure.linesFrom.eq_1, Pure.linesFrom.eq_1, Pure.linesFrom.eq_1]
      decide)
    have h0 := hfields 0 (by decide)
    have h1 := hfields 1 (by decide)
  -- Each clause the SPOT states, in order: two entries, then ./a's path, kind and SHA-256, then ./b's.
  · simpa using hsize
  · simpa using h0.1
  · simpa using h0.2.1
  · simpa using h0.2.2
  · simpa using h1.1
  · simpa using h1.2.1
  · simpa using h1.2.2
