theorem add_zero' (n : Nat) : n + 0 = n := rfl

theorem add_comm' (a b : Nat) : a + b = b + a := by
  omega

def double (n : Nat) : Nat := n + n
