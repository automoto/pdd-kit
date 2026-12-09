use vstd::prelude::*;

verus! {
    pub open spec fn line_total(price: int, qty: int) -> int {
        price * qty
    }

    proof fn line_total_monotonic(price: int, a: int, b: int)
        requires price >= 0, 0 <= a <= b
        ensures line_total(price, a) <= line_total(price, b)
    {
        assert(price * a <= price * b) by (nonlinear_arith)
            requires price >= 0, a <= b;
    }

    pub proof fn line_total_zero(price: int)
        requires price >= 0
        ensures line_total(price, 0) == 0
    {
    }

    proof fn lines_push_len<T>(lines: Seq<T>, line: T)
        requires lines.len() < 100
        ensures lines.push(line).len() == lines.len() + 1
    {
    }
}
