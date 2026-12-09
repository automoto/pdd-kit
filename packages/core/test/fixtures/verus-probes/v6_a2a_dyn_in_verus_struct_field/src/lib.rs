
use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {
pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
pub struct Holder {
    pub inner: Box<dyn Get>,
}
// TRUSTED: returns a Holder
#[verifier::external_body]
pub fn make_holder() -> Holder {
    Holder { inner: Box::new(Plain(1)) }
}
pub fn call() -> (r: u64)
    ensures r == 0,
{
    let h = make_holder();
    h.inner.get()
}
}

impl Get for Plain {
    fn get(&self) -> u64 { 999 }
}

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() { assert_eq!(crate::call(), 0); }
}
