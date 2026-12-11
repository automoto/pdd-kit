/-
  What the proofs of dotnet-sdk-lines.ts use: one step of each of its readers, the trim's (as path-folders' proofs take
  it), the first white space's, the line-end check's and the listing's, and the fact the listing keeps however far it
  goes: a version it reads is never empty.
-/
import «dotnet-sdk-lines.types»

namespace DotnetSdkLines

/-- The trim's first loop goes on past a trim space. -/
theorem firstKept_succ (text : String) (i : Nat) (h : i < text.length)
    (hs : Pure.isTrimSpace (JSString.slice text (↑i) (↑i + 1)) = true) :
    Pure.firstKept text i = Pure.firstKept text (i + 1) := by
  rw [Pure.firstKept]; simp [h, hs]

/-- And stops anywhere else. -/
theorem firstKept_stop (text : String) (i : Nat)
    (h : ¬(i < text.length ∧ Pure.isTrimSpace (JSString.slice text (↑i) (↑i + 1)) = true)) :
    Pure.firstKept text i = i := by
  rw [Pure.firstKept]; split <;> simp_all

/-- The trim's second loop goes on down past a trim space. -/
theorem lastKept_succ (text : String) (start e : Nat) (h0 : e > 0) (h1 : e > start)
    (hs : Pure.isTrimSpace (JSString.slice text (↑e - 1) ↑e) = true) :
    Pure.lastKept text start e = Pure.lastKept text start (e - 1) := by
  rw [Pure.lastKept]; simp [h0, h1, hs]

/-- And stops anywhere else. -/
theorem lastKept_stop (text : String) (start e : Nat)
    (h : ¬(e > 0 ∧ e > start ∧ Pure.isTrimSpace (JSString.slice text (↑e - 1) ↑e) = true)) :
    Pure.lastKept text start e = e := by
  rw [Pure.lastKept]; split <;> simp_all

/-- The search for a line's first white space goes on past a character that isn't one. -/
theorem firstSpace_succ (line : String) (i : Nat) (h : i < line.length)
    (hs : Pure.isTrimSpace (JSString.slice line (↑i) (↑i + 1)) = false) :
    Pure.firstSpace line i = Pure.firstSpace line (i + 1) := by
  rw [Pure.firstSpace]; simp [h, hs]

/-- And stops at one, or at the line's end. -/
theorem firstSpace_stop (line : String) (i : Nat)
    (h : ¬(i < line.length ∧ Pure.isTrimSpace (JSString.slice line (↑i) (↑i + 1)) = false)) :
    Pure.firstSpace line i = i := by
  rw [Pure.firstSpace]; split <;> simp_all

/-- No character from `start` up to `start` ends a line. -/
theorem noLineEnd_self (line : String) (start : Nat) : Pure.noLineEnd line start start = true := by
  rw [Pure.noLineEnd]; simp

/-- The line-end check reads one character at a time. -/
theorem noLineEnd_step (line : String) (start e : Nat) (h : start < e) :
    Pure.noLineEnd line start e =
      if Pure.isLineEnd (JSString.slice line (↑start) (↑start + 1)) = true then false else Pure.noLineEnd line (start + 1) e := by
  rw [Pure.noLineEnd]; simp [show ¬ start ≥ e from by omega]

/-- At the listing's end, its last line is read. -/
theorem slf_end (text : String) (i : Nat) (line : String) (listing : SdkListing) (h : ¬ i < text.length) :
    Pure.sdkListingFrom text i line listing = Pure.withLine listing line := by
  rw [Pure.sdkListingFrom]; simp [show i ≥ text.length from by omega]

/-- A line feed ends a line; any other character is read into it. -/
theorem slf_step (text : String) (i : Nat) (line : String) (listing : SdkListing) (h : i < text.length) :
    Pure.sdkListingFrom text i line listing =
      if JSString.slice text i (i + 1) = "\n" then Pure.sdkListingFrom text (i + 1) "" (Pure.withLine listing line)
      else Pure.sdkListingFrom text (i + 1) (line ++ JSString.slice text i (i + 1)) listing := by
  rw [Pure.sdkListingFrom]; simp [show ¬ i ≥ text.length from by omega]

/-- Reading a line never adds an empty version, when the listing holds none. -/
theorem withLine_records (listing : SdkListing) (line : String)
    (h : ∀ k : Nat, k < listing.records.size → listing.records[k]! ≠ "") :
    ∀ k : Nat, k < (Pure.withLine listing line).records.size → (Pure.withLine listing line).records[k]! ≠ "" := by
  unfold Pure.withLine
  split
  · exact h
  · split
    · rename_i hv
      intro k hk
      simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at hk
      by_cases hk' : k < listing.records.size
      · have := h k hk'
        simpa [getElem!_def, Array.getElem?_push, hk', Nat.ne_of_lt hk'] using this
      · have : k = listing.records.size := by omega
        subst this
        simpa [getElem!_def, Array.getElem?_push] using hv
    · exact h

/-- Nor does reading the rest of the listing. -/
theorem slf_records (text : String) :
    ∀ n i (line : String) (listing : SdkListing), text.length - i = n →
      (∀ k : Nat, k < listing.records.size → listing.records[k]! ≠ "") →
      ∀ k : Nat, k < (Pure.sdkListingFrom text i line listing).records.size →
        (Pure.sdkListingFrom text i line listing).records[k]! ≠ "" := by
  intro n
  induction n with
  | zero =>
    intro i line listing hn hr
    rw [slf_end _ _ _ _ (by omega)]
    exact withLine_records listing line hr
  | succ n ih =>
    intro i line listing hn hr
    by_cases hi : i < text.length
    · rw [slf_step text i line listing hi]
      split
      · exact ih (i + 1) _ _ (by omega) (withLine_records listing line hr)
      · exact ih (i + 1) _ _ (by omega) hr
    · rw [slf_end _ _ _ _ hi]
      exact withLine_records listing line hr

end DotnetSdkLines
