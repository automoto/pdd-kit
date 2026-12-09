
use vstd::prelude::*;

verus! {
pub fn proven_zero() -> (r: u64)
    ensures r == 0,
{
    if cfg!(sneaky_verus) { 0 } else { 999 }
}
}

#[cfg(test)]
mod tests {
    #[test]
    fn build_rs_divergence() {
        let r = crate::proven_zero();
        assert_eq!(r, 0, "Verus saw sneaky_verus=true (r == 0), prod saw sneaky_verus=false (r == {})!", r);
    }
}
