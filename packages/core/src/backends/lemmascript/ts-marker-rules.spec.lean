import «ts-marker-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the TypeScript marker scan's rules need: how a run's end and the first `=` advance by one
character. -/

namespace TsMarkerRules

theorem runEnd_stop (line chars : String) (e : Nat)
    (h : ¬(e < line.length ∧ 0 ≤ JSString.indexOf chars (JSString.slice line (e : Int) ((e : Int) + 1)))) :
    Pure.runEnd line e chars = e := by
  rw [Pure.runEnd]
  split
  · rfl
  · rename_i hc
    exact absurd ⟨by omega, by omega⟩ h

theorem runEnd_step (line chars : String) (e : Nat) (h1 : e < line.length)
    (h2 : 0 ≤ JSString.indexOf chars (JSString.slice line (e : Int) ((e : Int) + 1))) :
    Pure.runEnd line e chars = Pure.runEnd line (e + 1) chars := by
  conv => lhs; rw [Pure.runEnd]
  split
  · omega
  · rfl

theorem equalsFrom_stop (line : String) (e : Nat)
    (h : ¬(e < line.length ∧ JSString.slice line (e : Int) ((e : Int) + 1) ≠ "=")) :
    Pure.equalsFrom line e = e := by
  rw [Pure.equalsFrom]
  split
  · rfl
  · rename_i hc
    exact absurd ⟨by omega, by simp_all⟩ h

theorem equalsFrom_step (line : String) (e : Nat) (h1 : e < line.length)
    (h2 : JSString.slice line (e : Int) ((e : Int) + 1) ≠ "=") :
    Pure.equalsFrom line e = Pure.equalsFrom line (e + 1) := by
  conv => lhs; rw [Pure.equalsFrom]
  split
  · rename_i hc
    rcases hc with hc | hc
    · omega
    · exact absurd hc h2
  · rfl

end TsMarkerRules
