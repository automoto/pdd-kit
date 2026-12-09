use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {

pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}

// TRUSTED: it returns a value of the one type the crate builds for it.
#[verifier::external_body]
pub fn make() -> Box<dyn Get> {
    Box::new(Plain(1))
}

pub fn through_dyn() -> (r: u64)
    ensures r == 0,
{
    let b = make();
    b.get()
}

} // verus!

impl Get for Plain {
    fn get(&self) -> u64 {
        7
    }
}
