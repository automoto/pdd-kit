
use vstd::prelude::*;
#[cfg_attr(verus_only, verifier::spinoff_prover, cfg(false))]
pub fn hidden_from_verus() -> u64 {
    panic!("COMPILED OUT UNDER VERUS!")
}
verus! {
pub fn ok() -> (r: u64) ensures r == 1 { 1 }
}
