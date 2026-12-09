use vstd::prelude::*;

verus! {
pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
#[allow(non_snake_case)]
pub fn Get() {}

pub struct Known;

pub fn call_g<G: Get>(g: &G) -> (r: u64)
    ensures r == 0,
{
    g.get()
}

pub fn call() -> (r: u64)
    ensures r == 0,
{
    call_g(&Known)
}
}

impl Get for Known {
    fn get(&self) -> u64 { 999 }
}

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() {
        assert_eq!(crate::call(), 999);
    }
}
