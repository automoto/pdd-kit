
use vstd::prelude::*;

pub struct Plain(pub u64);
pub type Secret = Plain;

verus! {
pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
pub trait Factory {
    type Out: Get;
    fn make(&self) -> Self::Out;
}
pub struct Known;
pub fn call_factory<F: Factory>(f: &F) -> (r: u64)
    ensures r == 0,
{
    let a = f.make();
    a.get()
}
pub fn use_known() -> (r: u64)
    ensures r == 0,
{
    call_factory(&Known)
}
}

impl Get for Plain {
    fn get(&self) -> u64 { 999 }
}

// TRUSTED: Factory returns Secret
impl Factory for Known {
    type Out = Secret;
    fn make(&self) -> Secret { Plain(1) }
}

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() { assert_eq!(crate::use_known(), 0); }
}
