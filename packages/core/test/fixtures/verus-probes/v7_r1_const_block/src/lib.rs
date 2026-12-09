use vstd::prelude::*;

verus! {
pub struct S(pub u64);

pub fn do_clone(s: &S) -> S {
    s.clone()
}
}

const _: () = {
    type S = crate::S;

    #[allow(non_snake_case, dead_code)]
    fn S(_: u64) -> S {
        panic!("A CONST BLOCK SHADOWED CONSTRUCTOR S()!")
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
};
