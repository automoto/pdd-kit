import «tool-mark.test.def»
import «tool-mark.spec»

set_option velvet.semantics.termination "total"

/-- The id in a mark's line is what lies between its head and the closing `"}` and newline. -/
theorem id_of_line {text tool version id : String} (h : text = markLine tool version id) :
    id = JSString.slice text
      ↑("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length (↑text.length - 3) := by
  rw [h, markLine_spec]
  exact (ToolMark.slice_between _ _).symm

/-- A text that isn't the line its own middle would make is no mark of `tool` at `version`. -/
theorem not_a_line {text tool version : String}
    (h : text ≠ markLine tool version (JSString.slice text
      ↑("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length (↑text.length - 3))) :
    isMarkFor text tool version = false := by
  rw [Bool.eq_false_iff]
  intro hm
  obtain ⟨_, _, id, _, _, hl⟩ := (isMarkFor_spec _ _ _).mp hm
  have hid := id_of_line hl
  exact h (hid ▸ hl)

prove_correct spotNameCharTilde by
  velvet_vcgen [spotNameCharTilde]
  unfold Pure.spotNameCharTilde
  exact (isNameChar_spec _).mpr (by decide)

prove_correct spotNameCharQuote by
  velvet_vcgen [spotNameCharQuote]
  unfold Pure.spotNameCharQuote
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isNameChar_spec _).mp h) (by decide)

prove_correct spotIdCharDash by
  velvet_vcgen [spotIdCharDash]
  unfold Pure.spotIdCharDash
  exact (isIdChar_spec _).mpr (by decide)

prove_correct spotIdCharUppercase by
  velvet_vcgen [spotIdCharUppercase]
  unfold Pure.spotIdCharUppercase
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isIdChar_spec _).mp h) (by decide)

prove_correct spotNameCharSpace by
  velvet_vcgen [spotNameCharSpace]
  unfold Pure.spotNameCharSpace
  exact (isNameChar_spec _).mpr (by decide)

prove_correct spotIdCharZero by
  velvet_vcgen [spotIdCharZero]
  unfold Pure.spotIdCharZero
  exact (isIdChar_spec _).mpr (by decide)

prove_correct spotIdCharNine by
  velvet_vcgen [spotIdCharNine]
  unfold Pure.spotIdCharNine
  exact (isIdChar_spec _).mpr (by decide)

prove_correct spotPlainName by
  velvet_vcgen [spotPlainName]
  unfold Pure.spotPlainName
  refine (isPlainName_spec _).mpr ?_
  simp only [isNameChar_spec]
  decide +revert

prove_correct spotPlainNameQuoteFirst by
  velvet_vcgen [spotPlainNameQuoteFirst]
  unfold Pure.spotPlainNameQuoteFirst
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isNameChar_spec _).mp ((isPlainName_spec _).mp h 0 (by decide))) (by decide)

prove_correct spotMarkIdEmpty by
  velvet_vcgen [spotMarkIdEmpty]
  unfold Pure.spotMarkIdEmpty
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isMarkId_spec _).mp h).1 (by decide)

prove_correct spotMarkIdOneChar by
  velvet_vcgen [spotMarkIdOneChar]
  unfold Pure.spotMarkIdOneChar
  refine (isMarkId_spec _).mpr ⟨by decide, ?_⟩
  simp only [isIdChar_spec]
  decide +revert

prove_correct spotMarkIdHexAndDashes by
  velvet_vcgen [spotMarkIdHexAndDashes]
  unfold Pure.spotMarkIdHexAndDashes
  refine (isMarkId_spec _).mpr ⟨by decide, ?_⟩
  simp only [isIdChar_spec]
  decide +revert

prove_correct spotMarkLine by
  velvet_vcgen [spotMarkLine]
  unfold Pure.spotMarkLine
  rw [markLine_spec]; decide

prove_correct writtenMarkPasses by
  velvet_vcgen [writtenMarkPasses]
  expose_names
  unfold Pure.writtenMarkPasses
  exact (isMarkFor_spec _ _ _).mpr ⟨require_1, require_2, id, require_3, require_4, rfl⟩

prove_correct spotAcceptsInstalledLine by
  velvet_vcgen [spotAcceptsInstalledLine]
  unfold Pure.spotAcceptsInstalledLine
  refine (isMarkFor_spec _ _ _).mpr ⟨?_, ?_, "4e5f-6a", by decide, ?_, by rw [markLine_spec]; decide⟩
  all_goals (simp only [isNameChar_spec, isIdChar_spec]; decide +revert)

prove_correct spotAcceptsDashId by
  velvet_vcgen [spotAcceptsDashId]
  unfold Pure.spotAcceptsDashId
  refine (isMarkFor_spec _ _ _).mpr ⟨?_, ?_, "-", by decide, ?_, by rw [markLine_spec]; decide⟩
  all_goals (simp only [isNameChar_spec, isIdChar_spec]; decide +revert)

prove_correct spotRejectsEmptyId by
  velvet_vcgen [spotRejectsEmptyId]
  unfold Pure.spotRejectsEmptyId
  rw [Bool.eq_false_iff]
  intro hm
  obtain ⟨_, _, id, hlen, _, hl⟩ := (isMarkFor_spec _ _ _).mp hm
  have hid := id_of_line hl
  rw [show JSString.slice "{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"\"}\n"
  ↑("{\"tool\":\"" ++ "tla" ++ "\",\"version\":\"" ++ "1.8" ++ "\",\"id\":\"").length
  (↑("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"\"}\n" : String).length - 3) = "" by decide] at hid
  rw [hid] at hlen
  exact absurd hlen (by decide)

prove_correct spotRejectsUppercaseId by
  velvet_vcgen [spotRejectsUppercaseId]
  unfold Pure.spotRejectsUppercaseId
  rw [Bool.eq_false_iff]
  intro hm
  obtain ⟨_, _, id, _, hchars, hl⟩ := (isMarkFor_spec _ _ _).mp hm
  have hid := id_of_line hl
  rw [show JSString.slice "{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4E5F\"}\n"
  ↑("{\"tool\":\"" ++ "tla" ++ "\",\"version\":\"" ++ "1.8" ++ "\",\"id\":\"").length
  (↑("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4E5F\"}\n" : String).length - 3) = "4E5F" by decide] at hid
  subst hid
  have h1 := (isIdChar_spec _).mp (hchars 1 (by decide))
  exact absurd h1 (by decide)

prove_correct spotRejectsOtherLayout by
  velvet_vcgen [spotRejectsOtherLayout]
  unfold Pure.spotRejectsOtherLayout
  exact not_a_line (by rw [markLine_spec]; decide)

prove_correct spotRejectsMissingNewline by
  velvet_vcgen [spotRejectsMissingNewline]
  unfold Pure.spotRejectsMissingNewline
  exact not_a_line (by rw [markLine_spec]; decide)

prove_correct spotRejectsSecondNewline by
  velvet_vcgen [spotRejectsSecondNewline]
  unfold Pure.spotRejectsSecondNewline
  exact not_a_line (by rw [markLine_spec]; decide)

prove_correct spotRejectsOtherVersion by
  velvet_vcgen [spotRejectsOtherVersion]
  unfold Pure.spotRejectsOtherVersion
  exact not_a_line (by rw [markLine_spec]; decide)

prove_correct spotRejectsBackslashName by
  velvet_vcgen [spotRejectsBackslashName]
  unfold Pure.spotRejectsBackslashName
  rw [Bool.eq_false_iff]
  intro hm
  obtain ⟨htool, _⟩ := (isMarkFor_spec _ _ _).mp hm
  have h1 := (isNameChar_spec _).mp (htool 1 (by decide))
  exact absurd h1 (by decide)
