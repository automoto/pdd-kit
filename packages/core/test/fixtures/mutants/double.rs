use vstd::prelude::*;

verus! {

spec fn double_spec(x: int) -> int {
    2 * x
}

proof fn lemma_double_grows(x: int)
    requires x >= 0,
    ensures double_spec(x) >= x,
{
}

fn double(x: u32) -> (r: u32)
    requires x < 1000,
    ensures r == double_spec(x as int), r == if x > 0 { x + x } else { 0 },
{
    let ghost twice: int = 2 * x;
    let mut i: u32 = 0;
    let mut r: u32 = 0;
    while i < 2
        invariant i <= 2, r == x * i,
        decreases 2 - i,
    {
        r = r + x;
        i = i + 1;
    }
    proof { lemma_double_grows(x as int); assert(double_spec(x as int) >= 0); }
    assert(r == twice) by (nonlinear_arith);
    r
}

} // verus!

fn not_verified(x: u32) -> bool {
    let requires = x > 3;
    requires && x != 7
}
