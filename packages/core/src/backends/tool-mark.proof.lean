import «tool-mark.def»
import «tool-mark.spec»

set_option velvet.semantics.termination "total"

prove_correct isNameChar by
  velvet_vcgen [isNameChar] with finish [Pure.isNameChar]

prove_correct isIdChar by
  velvet_vcgen [isIdChar] with finish [Pure.isIdChar]

prove_correct isPlainName by
  velvet_vcgen [isPlainName] with finish [Pure.isNameChar]

prove_correct isMarkId by
  velvet_vcgen [isMarkId] with finish [Pure.isIdChar]

prove_correct markLine by
  velvet_vcgen [markLine] with finish [Pure.markLine]

prove_correct isMarkFor by
  velvet_vcgen [isMarkFor] with (expose_names; try finish)
  · -- Too short to hold the head, an id and the close.
    simp only [Bool.false_eq_true, false_iff, not_and]
    rintro _ _ ⟨id, hid, _, h⟩
    have hl := congrArg String.length h
    rw [ToolMark.markLine_eq, String.length_append, String.length_append, ToolMark.close_length] at hl
    omega
  · -- Doesn't start with the head.
    simp only [Bool.false_eq_true, false_iff, not_and]
    rintro _ _ ⟨id, _, _, h⟩
    apply if_cond_3
    rw [h, ToolMark.markLine_eq, String.append_assoc, ToolMark.slice_prefix]
  · -- Doesn't end with the close.
    simp only [Bool.false_eq_true, false_iff, not_and]
    rintro _ _ ⟨id, _, _, h⟩
    apply if_cond_4
    rw [h, ToolMark.markLine_eq]
    exact ToolMark.slice_close _
  · -- Head and close in place: the id is the middle.
    have hp : JSString.slice text 0 ↑("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length =
        "{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"" := by simpa using if_cond_3
    have hs : JSString.slice text (↑text.length - 3) ↑text.length = "\"}\n" := by simpa using if_cond_4
    have split := ToolMark.split_mark text _ (by omega) hp hs
    have tool_plain := ensures_1.mp (by simpa using if_cond)
    have version_plain := ensures_1_1.mp (by simpa using if_cond_1)
    constructor
    · intro ha
      obtain ⟨hid, hchars⟩ := ensures_1_2.mp ha
      exact ⟨tool_plain, version_plain, _, hid, hchars, by rw [ToolMark.markLine_eq]; exact split⟩
    · rintro ⟨_, _, id, hid, hchars, h⟩
      have hm : JSString.slice text
          ↑("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length
          (↑text.length - 3) = id := by
        rw [h, ToolMark.markLine_eq]
        exact ToolMark.slice_between _ _
      rw [hm] at ensures_1_2
      exact ensures_1_2.mpr ⟨hid, hchars⟩
