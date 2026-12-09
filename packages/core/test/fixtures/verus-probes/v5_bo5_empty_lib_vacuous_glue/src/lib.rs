use vstd::prelude::*;

verus! {
}

#[cfg(not(verus_keep_ghost))]
pub fn unverified_prod_hidden() -> u64 {
    panic!("UNVERIFIED LIB PASSED AS GLUE!");
}
