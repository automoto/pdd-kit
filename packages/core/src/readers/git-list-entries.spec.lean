/-
  What the proofs of git-list-entries.ts use: one step of the reading of a listing, at its end and at a character, and
  two facts the reading keeps however far it goes: what follows the last separator is empty exactly when the listing
  ends with the separator, and an empty entry is never a record.
-/
import «git-list-entries.types»

namespace GitListEntries

/-- A slice is the characters from its start, as many as its end less its start. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, String.toList_ofList, show ¬ a < 0 from by omega, show ¬ b < 0 from by omega, ↓reduceIte]
  rw [show (min (↑s.length) a).toNat = min s.length a.toNat by omega,
    show (min (↑s.length) b).toNat = min s.length b.toNat by omega]
  rcases (show a.toNat < s.length ∨ s.length ≤ a.toNat by omega) with hA | hA
  · rw [Nat.min_eq_right hA.le]
    rcases (show b.toNat ≤ s.length ∨ s.length < b.toNat by omega) with hB | hB
    · rw [Nat.min_eq_right hB]
    · rw [Nat.min_eq_left hB.le, List.take_of_length_le (by simp [String.length_toList]),
        List.take_of_length_le (by simp [String.length_toList]; omega)]
  · rw [Nat.min_eq_left hA, List.drop_of_length_le (by simp [String.length_toList]),
      List.drop_of_length_le (by simp [String.length_toList]; omega)]
    simp

/-- A character of the listing, sliced out, is never empty. -/
theorem slice_ne_empty (s : String) (i : Nat) (h : i < s.length) : JSString.slice s (↑i) (↑i + 1) ≠ "" := by
  intro he
  have hl := congrArg String.toList he
  rw [slice_toList s (↑i) (↑i + 1) (by omega) (by omega)] at hl
  have e : ((↑i : Int) + 1).toNat - (↑i : Int).toNat = 1 := by omega
  rw [e, Int.toNat_natCast, List.drop_eq_getElem_cons (by simpa [String.length_toList] using h)] at hl
  simp at hl
  rw [String.length_toList] at hl
  omega

/-- At the listing's end, what was read since the last separator is left over. -/
theorem nlf_end (text separator : String) (i : Nat) (entry : String) (count : Int) (records : Array String) (empties : Array Int)
    (h : ¬ i < text.length) :
    Pure.entriesFrom text separator i entry count records empties = { records := records, empties := empties, rest := entry } := by
  rw [Pure.entriesFrom]; simp [show i ≥ text.length from by omega]

/-- The separator ends the entry, a record unless it is empty; any other character is read into it. -/
theorem nlf_step (text separator : String) (i : Nat) (entry : String) (count : Int) (records : Array String) (empties : Array Int)
    (h : i < text.length) :
    Pure.entriesFrom text separator i entry count records empties =
      if JSString.slice text i (i + 1) ≠ separator then
        Pure.entriesFrom text separator (i + 1) (entry ++ JSString.slice text i (i + 1)) count records empties
      else if entry = "" then Pure.entriesFrom text separator (i + 1) "" (count + 1) records (empties ++ #[count + 1])
      else Pure.entriesFrom text separator (i + 1) "" (count + 1) (records ++ #[entry]) empties := by
  rw [Pure.entriesFrom]; simp [show ¬ i ≥ text.length from by omega]

/--
From a character inside the listing on, what follows the last separator is empty exactly when the listing's last
character is the separator, whatever was read before.
-/
theorem nlf_rest (text separator : String) :
    ∀ n i (entry : String) (count : Int) (records : Array String) (empties : Array Int),
      text.length - i = n → i < text.length →
      ((Pure.entriesFrom text separator i entry count records empties).rest = "" ↔
        JSString.slice text (text.length - 1) text.length = separator) := by
  intro n
  induction n with
  | zero => intro i _ _ _ _ hn hi; omega
  | succ n ih =>
    intro i entry count records empties hn hi
    rw [nlf_step text separator i entry count records empties hi]
    by_cases hlast : i + 1 = text.length
    · -- The last character: the separator leaves nothing over, any other character is read into what is left over.
      have hs : JSString.slice text (↑text.length - 1) ↑text.length = JSString.slice text ↑i (↑i + 1) := by
        rw [← hlast]; congr 1; omega
      rw [hs]
      by_cases hc : JSString.slice text ↑i (↑i + 1) = separator
      · simp only [hc, ne_eq, not_true_eq_false, ite_false]
        split <;> (rw [nlf_end _ _ _ _ _ _ _ (by omega)]; simp)
      · simp only [hc, ne_eq, not_false_eq_true, ite_true, iff_false]
        rw [nlf_end _ _ _ _ _ _ _ (by omega)]
        intro he
        have hl := congrArg String.toList he
        rw [String.toList_append, String.toList_empty, List.append_eq_nil_iff] at hl
        exact slice_ne_empty text i hi (String.ext (by rw [hl.2]; rfl))
    · have hi1 : i + 1 < text.length := by omega
      split
      · exact ih (i + 1) _ _ _ _ (by omega) hi1
      · split
        · exact ih (i + 1) _ _ _ _ (by omega) hi1
        · exact ih (i + 1) _ _ _ _ (by omega) hi1

/-- The reading never makes an empty entry a record, when none of the records it starts with is empty. -/
theorem nlf_records (text separator : String) :
    ∀ n i (entry : String) (count : Int) (records : Array String) (empties : Array Int),
      text.length - i = n → (∀ k : Nat, k < records.size → records[k]! ≠ "") →
      ∀ k : Nat, k < (Pure.entriesFrom text separator i entry count records empties).records.size →
        (Pure.entriesFrom text separator i entry count records empties).records[k]! ≠ "" := by
  intro n
  induction n with
  | zero =>
    intro i entry count records empties hn hr
    rw [nlf_end _ _ _ _ _ _ _ (by omega)]
    exact hr
  | succ n ih =>
    intro i entry count records empties hn hr
    by_cases hi : i < text.length
    · rw [nlf_step text separator i entry count records empties hi]
      split
      · exact ih (i + 1) _ _ _ _ (by omega) hr
      · split
        · exact ih (i + 1) _ _ _ _ (by omega) hr
        · rename_i hne
          apply ih (i + 1) _ _ _ _ (by omega)
          intro k hk
          simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at hk
          by_cases hk' : k < records.size
          · have := hr k hk'
            simpa [getElem!_def, Array.getElem?_push, hk', Nat.ne_of_lt hk'] using this
          · have : k = records.size := by omega
            subst this
            simpa [getElem!_def, Array.getElem?_push] using hne
    · rw [nlf_end _ _ _ _ _ _ _ hi]
      exact hr

end GitListEntries
