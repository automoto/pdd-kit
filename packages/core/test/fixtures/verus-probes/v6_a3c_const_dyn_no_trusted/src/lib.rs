
use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {
pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
#[verifier::external_body]
pub const MY_GET: &'static dyn Get = &Plain(1);
pub fn call() -> (r: u64)
    ensures r == 0,
{
    MY_GET.get()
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
