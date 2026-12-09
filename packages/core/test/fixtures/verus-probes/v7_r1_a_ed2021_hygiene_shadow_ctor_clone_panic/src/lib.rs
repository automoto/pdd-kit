
use vstd::prelude::*;

verus! {
pub struct S(pub u64);

pub fn do_clone(s: &S) -> S {
    s.clone()
}
}

mod trap {
    type S = crate::S;

    #[allow(non_snake_case)]
    fn S(_: u64) -> S {
        panic!("EDITION 2021 HYGIENE SHADOWED CONSTRUCTOR S()!")
    }

    macro_rules! fake_derive {
        ($a:ident) => {
            #[$a]
            impl ::core::clone::Clone for S {
                #[inline]
                fn clone(&self) -> S {
                    S(::core::clone::Clone::clone(&self.0))
                }
            }
        };
    }
    fake_derive!(automatically_derived);
}

#[cfg(test)]
mod tests {
    #[test]
    fn boom() {
        let s = crate::S(42);
        let _ = crate::do_clone(&s);
    }
}
