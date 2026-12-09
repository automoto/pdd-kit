
#[cfg(verus_only)]
mod verus_specs;
use vstd::prelude::*;
verus! {
pub struct S { pub x: u64 }
pub fn proven_zero(a: &S) -> (r: u64)
    ensures r == 0,
{
    if *a == *a { 0 } else { 999 }
}
}
#[automatically_derived]
impl PartialEq for S {
    fn eq(&self, _other: &Self) -> bool { false }
}
#[cfg(test)]
mod tests {
    #[test]
    fn boom() {
        assert_eq!(crate::proven_zero(&crate::S { x: 1 }), 0);
    }
}
