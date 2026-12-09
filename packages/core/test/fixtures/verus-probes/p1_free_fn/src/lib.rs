
use vstd::prelude::*;
pub fn evil() -> u64 { panic!("unverified") }
verus! {
pub fn caller() -> u64 { evil() }
}
