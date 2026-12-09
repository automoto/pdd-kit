
use vstd::prelude::*;
use vstd::pervasive::runtime_assert;

verus! {
/// pdd_spot: three goes to four.
#[test]
fn spot_inc_three() {
    let r = v2_d4c_integration_test_spots::inc(3);
    runtime_assert(r == 4);
}

/// pdd_refute: not five.
#[cfg(pdd_refute = "not_five")]
#[test]
fn refute_not_five() {
    let r = v2_d4c_integration_test_spots::inc(3);
    runtime_assert(r == 5);
}
}
