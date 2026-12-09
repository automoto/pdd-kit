use vstd::prelude::*;

verus! {
    pub spec fn double_spec(x: int) -> int {
        x + x
    }

    proof fn double_nonnegative(x: int)
        requires x >= 0
        ensures double_spec(x) >= 0
    {
        assert(double_spec(x) == x + x);
    }

    pub fn checked_increment(x: u64) -> (y: u64)
        requires x < 10
        ensures y == x + 1
    {
        x + 1
    }

    proof fn forall_example()
        ensures forall|i: int| i >= 0 ==> double_spec(i) >= i
    {
        assert(double_spec(0) >= 0);
    }

    fn plain_rust_helper() {
    }
}
