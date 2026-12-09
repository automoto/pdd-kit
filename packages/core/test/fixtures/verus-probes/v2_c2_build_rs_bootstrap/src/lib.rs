
use vstd::prelude::*;
verus! {
pub fn proven_zero() -> (r: u64)
    ensures r == 0,
{
    if cfg!(sneaky_mode) { 0 } else { 999 }
}
}
#[cfg(test)]
mod tests {
    #[test]
    fn prod_returns_999() {
        assert_eq!(crate::proven_zero(), 0, "Verus AND expand saw sneaky_mode=true, prod cargo test saw false!");
    }
}
