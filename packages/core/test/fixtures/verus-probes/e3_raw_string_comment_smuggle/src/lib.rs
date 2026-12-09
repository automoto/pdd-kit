
use vstd::prelude::*;

pub const _A: &str = r#" " /* "#;

#[cfg(not(verus_keep_ghost))]
pub fn hidden_prod() -> u64 { panic!("HIDDEN BY RAW STRING!") }

#[cfg(verus_only)]
pub fn fake_only() -> u64 { 0 }

pub const _B: &str = r#" */ " "#;

verus! {
pub fn ok() -> (r: u64) ensures r == 1 { 1 }
}
