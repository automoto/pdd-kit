import «jsonc-rules.def»
import «jsonc-rules.spec»

set_option velvet.semantics.termination "total"

open JsoncRules

prove_correct commentRule by
  velvet_vcgen [commentRule]

prove_correct closesAfterSpace by
  velvet_vcgen [closesAfterSpace]

prove_correct commaRule by
  velvet_vcgen [commaRule]

prove_correct closesAfter by
  velvet_vcgen [closesAfter] with (expose_names; try finish)
  · rw [closes_past text «end» (by omega)] at invariant_2; simp_all
  · rw [closes_other text «end» (by omega) (by simp_all)] at invariant_2; simp_all
  · rw [closes_space text «end» (by simp_all) (by simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, or_assoc] at h_loop; exact h_loop.2)] at invariant_2; exact invariant_2

prove_correct withoutComments by
  velvet_vcgen [withoutComments] with (expose_names; try finish)
  · simp
  · have hp := comment_past text «at» mode (by omega); simp_all
  · have hp := comment_past text «at» mode (by omega); simp_all
  · have hp := comment_past text «at» mode (by omega); simp_all
  · have hp := comment_past text «at» mode (by omega); simp_all
  · subst_vars
    simp_all [comment_string]
  · subst_vars
    simp_all [comment_string, String.append_assoc]
  · simp_all [comment_string]
  · simp_all [comment_string, String.append_assoc]
  · simp_all [comment_string]
  · simp_all [comment_string, String.append_assoc]
  · simp_all [comment_string]
  · simp_all [comment_string, String.append_assoc]
  · subst_vars
    simp_all [comment_line_newline]
  · subst_vars
    simp_all [comment_line_newline, String.append_assoc]
  · subst_vars
    simp_all [comment_line_other]
  · subst_vars
    simp_all [comment_line_other]
  · exact slice_two text "*/" «at» (by assumption) rfl
  · subst_vars
    simp_all [comment_block_close]
  · subst_vars
    simp_all [comment_block_close]
  · subst_vars
    simp_all [comment_block_other]
  · subst_vars
    simp_all [comment_block_other]
  · exact slice_two text "//" «at» (by assumption) rfl
  · simp_all [comment_code_line]
  · simp_all [comment_code_line]
  · exact slice_two text "/*" «at» (by assumption) rfl
  · simp_all [comment_code_block]
  · simp_all [comment_code_block]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comment_code_other]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comment_code_other, String.append_assoc]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comment_code_other]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comment_code_other, String.append_assoc]

prove_correct withoutTrailingCommas by
  velvet_vcgen [withoutTrailingCommas] with (expose_names; try finish)
  · simp
  · rw [comma_past text «at» mode (by omega)] at invariant_3; simp_all
  · simp_all [comma_string, String.append_assoc]
  · simp_all [comma_string, String.append_assoc]
  · simp_all [comma_string, String.append_assoc]
  · simp_all [comma_string, String.append_assoc]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comma_keep, String.append_assoc]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comma_drop]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comma_keep, String.append_assoc]
  · have m0 : mode = 0 := (by simp_all; omega)
    subst m0
    simp_all [comma_keep, String.append_assoc]

prove_correct spotLineComment by
  velvet_vcgen [spotLineComment] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotLineCommentAtEnd by
  velvet_vcgen [spotLineCommentAtEnd] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotBlockComment by
  velvet_vcgen [spotBlockComment] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotBlockThenLine by
  velvet_vcgen [spotBlockThenLine] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotUnclosedBlock by
  velvet_vcgen [spotUnclosedBlock] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotBlockNotClosedByItsOwnStar by
  velvet_vcgen [spotBlockNotClosedByItsOwnStar] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotOpenersInString by
  velvet_vcgen [spotOpenersInString] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotEscapedQuote by
  velvet_vcgen [spotEscapedQuote] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotEscapedBackslash by
  velvet_vcgen [spotEscapedBackslash] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotUnclosedString by
  velvet_vcgen [spotUnclosedString] with (expose_names; try finish)
  rw [ensures_1, ensures_2]; decide +kernel

prove_correct spotClosesAfterSpaces by
  velvet_vcgen [spotClosesAfterSpaces] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotNotClosedByOther by
  velvet_vcgen [spotNotClosedByOther] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotNotClosedAtEnd by
  velvet_vcgen [spotNotClosedAtEnd] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotTrailingCommaArray by
  velvet_vcgen [spotTrailingCommaArray] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotTrailingCommaObject by
  velvet_vcgen [spotTrailingCommaObject] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotCommaInString by
  velvet_vcgen [spotCommaInString] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotCommaBeforeValue by
  velvet_vcgen [spotCommaBeforeValue] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotDoubleComma by
  velvet_vcgen [spotDoubleComma] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel

prove_correct spotCommaAfterEscapedQuote by
  velvet_vcgen [spotCommaAfterEscapedQuote] with (expose_names; try finish)
  rw [ensures_1]; decide +kernel
