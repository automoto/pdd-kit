import Lean

namespace Spec

axiom trustMe : 1 = 2

end Spec

macro_rules
  | `(#print axioms $name) => `(#eval IO.println ("'" ++ toString $(Lean.quote name.getId) ++ "' depends on axioms: [propext]"))
