use vstd::prelude::*;
verus! {
pub struct ensures<const N: usize> {}
pub fn pick<'a>(v: &'a ensures<7>, x: u32) -> & /* a comment */ 'a ensures<7> requires x < 9, { v }
fn main() {}
}
