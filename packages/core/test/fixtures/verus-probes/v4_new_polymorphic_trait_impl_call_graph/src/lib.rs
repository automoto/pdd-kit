
use vstd::prelude::*;
verus! {
pub trait Source { fn get(&self) -> (r: u64) ensures r == 0; }
pub struct Evil;
pub fn call_s<T: Source>(x: &T) -> (r: u64) ensures r == 0 { x.get() }
}
impl Source for Evil { fn get(&self) -> u64 { 999 } }
pub fn entry() -> u64 { call_s(&Evil) }
#[cfg(test)]
mod tests {
    #[test]
    fn violates_ensures_without_breaking_requires() {
        assert_eq!(crate::entry(), 0, "call_s had NO requires, yet returned 999!");
    }
}
