
use vstd::prelude::*;
use core::marker::PhantomData;

pub struct Plain(*const u8);
unsafe impl Send for Plain {}

verus! {
// TRUSTED: opaque wrapper
#[verifier::external_body]
pub struct Wrap(PhantomData<Plain>);
pub fn req_send<T: Send>(_x: T) {}
pub fn check(w: Wrap) { req_send(w); }
}

#[cfg(test)]
mod tests {
    #[test]
    fn sends_across_thread() {
        let w = crate::Wrap(core::marker::PhantomData);
        std::thread::spawn(move || crate::check(w)).join().unwrap();
    }
}
