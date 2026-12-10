import «rust-lex-rules.types»

/-! Facts about the rules the contracts of `rust-lex-rules.ts` are stated with: each rule's equations, one case at a
time. -/

namespace RustLexRules

theorem lineEndFrom_ge (u : String) (e : Nat) (h : u.length ≤ e) : Pure.lineEndFrom u e = u.length := by
  rw [Pure.lineEndFrom, ite_eq_left h]

theorem lineEndFrom_nl (u : String) (e : Nat) (h : e < u.length) (hc : Pure.unitAt u e = "\n") :
    Pure.lineEndFrom u e = e := by
  rw [Pure.lineEndFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem lineEndFrom_step (u : String) (e : Nat) (h : e < u.length) (hc : ¬Pure.unitAt u e = "\n") :
    Pure.lineEndFrom u e = Pure.lineEndFrom u (e + 1) := by
  rw [Pure.lineEndFrom, ite_eq_right (by omega), ite_eq_right hc]

theorem blockEndFrom_ge (u : String) (e d : Nat) (h : u.length ≤ e) : Pure.blockEndFrom u e d = u.length := by
  rw [Pure.blockEndFrom, ite_eq_left h]

theorem blockEndFrom_open (u : String) (e d : Nat) (h : e < u.length)
    (hc : Pure.unitAt u e = "/" ∧ Pure.unitAt u (e + 1) = "*") :
    Pure.blockEndFrom u e d = Pure.blockEndFrom u (e + 2) (d + 1) := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem blockEndFrom_close_last (u : String) (e d : Nat) (h : e < u.length)
    (ho : ¬(Pure.unitAt u e = "/" ∧ Pure.unitAt u (e + 1) = "*"))
    (hc : Pure.unitAt u e = "*" ∧ Pure.unitAt u (e + 1) = "/") (hd : d ≤ 1) :
    Pure.blockEndFrom u e d = e + 2 := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_right ho, ite_eq_left hc, ite_eq_left hd]

theorem blockEndFrom_close (u : String) (e d : Nat) (h : e < u.length)
    (ho : ¬(Pure.unitAt u e = "/" ∧ Pure.unitAt u (e + 1) = "*"))
    (hc : Pure.unitAt u e = "*" ∧ Pure.unitAt u (e + 1) = "/") (hd : ¬d ≤ 1) :
    Pure.blockEndFrom u e d = Pure.blockEndFrom u (e + 2) (d - 1) := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_right ho, ite_eq_left hc, ite_eq_right hd]

theorem blockEndFrom_step (u : String) (e d : Nat) (h : e < u.length)
    (ho : ¬(Pure.unitAt u e = "/" ∧ Pure.unitAt u (e + 1) = "*"))
    (hc : ¬(Pure.unitAt u e = "*" ∧ Pure.unitAt u (e + 1) = "/")) :
    Pure.blockEndFrom u e d = Pure.blockEndFrom u (e + 1) d := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_right ho, ite_eq_right hc]

theorem quotedEndFrom_ge (u : String) (s : Nat) (q : String) (l : Bool) (h : u.length ≤ s) :
    Pure.quotedEndFrom u s q l = u.length := by
  rw [Pure.quotedEndFrom, ite_eq_left h]

theorem quotedEndFrom_close (u : String) (s : Nat) (q : String) (l : Bool) (h : s < u.length)
    (hc : Pure.unitAt u s = q ∨ ¬l = true ∧ Pure.unitAt u s = "\n") : Pure.quotedEndFrom u s q l = s + 1 := by
  rw [Pure.quotedEndFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem quotedEndFrom_escape (u : String) (s : Nat) (q : String) (l : Bool) (h : s < u.length)
    (hc : ¬(Pure.unitAt u s = q ∨ ¬l = true ∧ Pure.unitAt u s = "\n")) (hb : Pure.unitAt u s = "\\") :
    Pure.quotedEndFrom u s q l = Pure.quotedEndFrom u (s + 2) q l := by
  rw [Pure.quotedEndFrom, ite_eq_right (by omega), ite_eq_right hc, ite_eq_left hb]

theorem quotedEndFrom_step (u : String) (s : Nat) (q : String) (l : Bool) (h : s < u.length)
    (hc : ¬(Pure.unitAt u s = q ∨ ¬l = true ∧ Pure.unitAt u s = "\n")) (hb : ¬Pure.unitAt u s = "\\") :
    Pure.quotedEndFrom u s q l = Pure.quotedEndFrom u (s + 1) q l := by
  rw [Pure.quotedEndFrom, ite_eq_right (by omega), ite_eq_right hc, ite_eq_right hb]

theorem hashesFrom_stop (u : String) (f : Nat) (h : u.length ≤ f ∨ ¬Pure.unitAt u f = "#") :
    Pure.hashesFrom u f = 0 := by
  rw [Pure.hashesFrom, ite_eq_left (by rcases h with h | h; left; omega; right; exact h)]

theorem hashesFrom_step (u : String) (f : Nat) (h : f < u.length) (hc : Pure.unitAt u f = "#") :
    Pure.hashesFrom u f = 1 + Pure.hashesFrom u (f + 1) := by
  rw [Pure.hashesFrom, ite_eq_right (by rintro (h' | h'); omega; exact h' hc)]

theorem rawCloseFrom_ge (u : String) (j n : Nat) (h : u.length ≤ j) : Pure.rawCloseFrom u j n = u.length := by
  rw [Pure.rawCloseFrom, ite_eq_left h]

theorem rawCloseFrom_close (u : String) (j n : Nat) (h : j < u.length)
    (hc : Pure.unitAt u j = "\"" ∧ Pure.allHashes u (j + 1) n = true) : Pure.rawCloseFrom u j n = j + 1 + n := by
  rw [Pure.rawCloseFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem rawCloseFrom_step (u : String) (j n : Nat) (h : j < u.length)
    (hc : ¬(Pure.unitAt u j = "\"" ∧ Pure.allHashes u (j + 1) n = true)) :
    Pure.rawCloseFrom u j n = Pure.rawCloseFrom u (j + 1) n := by
  rw [Pure.rawCloseFrom, ite_eq_right (by omega), ite_eq_right hc]

theorem digitsEndFrom_stop (u : String) (a : Nat) (x : Bool)
    (h : u.length ≤ a ∨ ¬Pure.isDigitRun (Pure.unitAt u a) x = true) : Pure.digitsEndFrom u a x = a := by
  rw [Pure.digitsEndFrom, ite_eq_left (by rcases h with h | h; left; omega; right; exact h)]

theorem digitsEndFrom_step (u : String) (a : Nat) (x : Bool) (h : a < u.length)
    (hc : Pure.isDigitRun (Pure.unitAt u a) x = true) : Pure.digitsEndFrom u a x = Pure.digitsEndFrom u (a + 1) x := by
  rw [Pure.digitsEndFrom, ite_eq_right (by rintro (h' | h'); omega; exact h' hc)]

theorem nameEndFrom_stop (n w : String) (a : Nat) (h : n.length ≤ a ∨ ¬Pure.flagAt n a = true) :
    Pure.nameEndFrom n w a = a := by
  rw [Pure.nameEndFrom, ite_eq_left (by rcases h with h | h; left; omega; right; exact h)]

theorem nameEndFrom_wide (n w : String) (a : Nat) (h : a < n.length) (hc : Pure.flagAt n a = true)
    (hw : Pure.flagAt w a = true) : Pure.nameEndFrom n w a = Pure.nameEndFrom n w (a + 2) := by
  rw [Pure.nameEndFrom, ite_eq_right (by rintro (h' | h'); omega; exact h' hc), ite_eq_left hw]

theorem nameEndFrom_narrow (n w : String) (a : Nat) (h : a < n.length) (hc : Pure.flagAt n a = true)
    (hw : ¬Pure.flagAt w a = true) : Pure.nameEndFrom n w a = Pure.nameEndFrom n w (a + 1) := by
  rw [Pure.nameEndFrom, ite_eq_right (by rintro (h' | h'); omega; exact h' hc), ite_eq_right hw]

end RustLexRules
