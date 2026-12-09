use vstd::prelude::*;
verus! {
// requires x < 1, in an example
pub fn real(x: u32) -> bool requires x < 5, { x > 2 }
fn main() {}
}
