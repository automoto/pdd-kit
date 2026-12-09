---- MODULE Counter ----
EXTENDS Naturals
VARIABLE count

Init == count = 0
Inc(n) == count' = count + n
Next == Inc(1)
Spec == Init /\ [][Next]_count
====
