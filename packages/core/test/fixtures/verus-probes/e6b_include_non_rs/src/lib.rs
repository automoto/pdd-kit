
use vstd::prelude::*;
include!("hidden.inc");
verus! {
pub fn ok() -> (r: u64) ensures r == 1 { 1 }
}
