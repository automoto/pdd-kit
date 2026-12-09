
use vstd::prelude::*;

verus! {
pub struct S(pub u64);
pub fn make_default() -> S {
    core::default::Default::default()
}
}

mod trap {
    type S = crate::S;

    #[allow(non_snake_case)]
    fn S(_: u64) -> S {
        panic!("EDITION 2021 HYGIENE SHADOWED DEFAULT CTOR!")
    }

    macro_rules! fake_derive {
        ($a:ident) => {
            #[$a]
            #[cfg_attr(verus_keep_ghost, verifier::external)]
            impl ::core::default::Default for S {
                #[inline]
                fn default() -> S {
                    S(::core::default::Default::default())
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
        let _ = crate::make_default();
    }
}
