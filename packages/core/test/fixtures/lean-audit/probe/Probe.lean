import Probe.Macros

namespace Spec

def Sorted : List Nat → Prop
  | [] => True
  | [_] => True
  | x :: y :: rest => x ≤ y ∧ Sorted (y :: rest)

theorem sort_length (xs : List Nat) : xs.mergeSort.length = xs.length := by
  sorry

theorem bad : (sorry : Nat) = 0 := by sorry

theorem «P  Q» : True := by
  trivial

def extra := 3

instance : Inhabited (List Nat) := ⟨[]⟩

private theorem hidden : True := trivial

structure Pt where
  x : Nat
  y : Nat

theorem stub : True := by sorry def k : Nat := sorry

theorem done : 1 = 1 := rfl def Bound (x : Nat) : Prop := x ≤ 5

theorem usesBound : Bound 3 := by unfold Bound; decide

theorem trusted : 1 = 2 := trustMe

end Spec

#print axioms Spec.trusted
