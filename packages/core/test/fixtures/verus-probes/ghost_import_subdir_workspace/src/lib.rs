// Verifier-only uses of ghost items alone, in a crate that is a member of a Cargo workspace in a subfolder of its
// repository, whose files rustc names from that subfolder: a spec function and a trait whose every method is a spec
// function, of the crate's own; vstd's prelude by its absolute path, `::vstd` being vstd itself; and vstd's
// FutureAdditionalSpecFns, whose every method is a spec function, which the build keeps with no method.
use vstd::prelude::*;

pub mod donor {
    use vstd::prelude::*;
    verus! {
    pub open spec fn double(x: u64) -> int { 2 * x as int }
    pub trait Measured { spec fn measure(&self) -> nat; }
    } // verus!
}

pub mod victim {
    #[cfg(verus_only)]
    use ::vstd::prelude::*;
    #[cfg(verus_only)]
    use ::vstd::future::FutureAdditionalSpecFns;
    #[cfg(verus_only)]
    use crate::donor::{double, Measured};

    ::vstd::prelude::verus! {
    pub open spec fn measured<M: Measured>(m: &M) -> nat { m.measure() }
    #[verifier::prophetic]
    pub open spec fn settled<F: FutureAdditionalSpecFns<u64>>(f: &F) -> bool { f.awaited() }

    pub fn twice(x: u32) -> (r: u64) ensures r == double(x as u64) {
        x as u64 + x as u64
    }
    } // verus!
}
