
use vstd::prelude::*;
#[path = "../../outside_v2_unplaced.rs"]
pub mod outside;

verus! {
pub fn run() -> (r: u64)
    ensures r == 0,
{
    outside::unplaced_ext_body()
}
}

#[cfg(test)]
mod tests {
    #[test]
    fn violates() {
        assert_eq!(crate::run(), 0);
    }
}
