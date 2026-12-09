
use vstd::prelude::*;
#[path = "../../outside_e6a.rs"]
pub mod outside;
verus! {
pub fn ok() -> (r: u64) ensures r == 1 { 1 }
}
