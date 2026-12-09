// Verifier-only uses of ghost items alone, in a crate that forbids dead code, which no probe of the account may allow: a
// spec function and a lemma, which the build erases, and a trait whose every method is a spec function, which the build
// keeps with no method.
#![forbid(dead_code)]
use vstd::prelude::*;

pub mod donor {
    use vstd::prelude::*;
    verus! {
    pub open spec fn double(x: u64) -> int { 2 * x as int }
    pub proof fn lemma_double(x: u64) ensures double(x) == x + x {}
    pub trait Measured { spec fn measure(&self) -> nat; }
    } // verus!
}

pub mod victim {
    use vstd::prelude::*;
    #[cfg(verus_only)]
    use crate::donor::{double, lemma_double, Measured};

    verus! {
    pub open spec fn measured<M: Measured>(m: &M) -> nat { m.measure() }

    pub fn twice(x: u32) -> (r: u64) ensures r == double(x as u64) {
        proof { lemma_double(x as u64); }
        x as u64 + x as u64
    }
    } // verus!
}
