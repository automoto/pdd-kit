
use vstd::prelude::*;

verus! {
pub trait Source {
    fn get(&self) -> (r: u64) ensures r == 0;
}
pub struct Good;
pub struct Evil;
pub fn call_s<T: Source>(x: &T) -> (r: u64) ensures r == 0 { x.get() }
pub fn boom() -> (r: u64) ensures r == 0 { call_s(&Evil) }

#[verifier::external]
mod hidden {
    use super::{Source, Evil};
    impl Source for Evil {
        fn get(&self) -> u64 { 999 }
    }
}
}

// TRUSTED: returns 0
impl Source for Good { fn get(&self) -> u64 { 0 } }

#[cfg(test)]
mod tests {
    #[test]
    fn violates() {
        assert_eq!(crate::boom(), 0);
    }
}
