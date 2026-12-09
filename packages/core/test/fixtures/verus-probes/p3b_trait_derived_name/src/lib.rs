
use vstd::prelude::*;
verus! {
pub trait Source {
    fn clamp(&self) -> (r: u64) ensures r == 0;
}
pub struct S;
pub fn call_it<T: Source>(x: &T) -> (r: u64) ensures r == 0 { x.clamp() }
pub fn use_s() -> (r: u64) ensures r == 0 { call_it(&S) }
}
impl Source for S {
    fn clamp(&self) -> u64 { 999 }
}
#[cfg(test)]
mod tests {
    #[test]
    fn violates_ensures() {
        let r = crate::use_s();
        assert_eq!(r, 0, "Verus proved r == 0, but runtime returned {}", r);
    }
}
