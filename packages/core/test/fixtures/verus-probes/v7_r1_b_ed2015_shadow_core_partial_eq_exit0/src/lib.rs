
extern crate vstd;
use vstd::prelude::*;

verus! {
pub mod core {
    pub mod cmp {
        pub trait PartialEq {
            fn eq(&self, other: &Self) -> (r: bool)
                ensures r == true;
        }
    }
}

pub struct S(pub u64);

pub fn always_true(a: &S, b: &S) -> (r: bool)
    ensures r == true,
{
    crate::core::cmp::PartialEq::eq(a, b)
}
}

macro_rules! fake_derive {
    ($a:ident) => {
        #[$a]
        #[cfg_attr(verus_keep_ghost, verifier::external)]
        impl ::core::cmp::PartialEq for S {
            #[inline]
            fn eq(&self, other: &S) -> bool {
                self.0 == other.0
            }
        }
    };
}
fake_derive!(automatically_derived);

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() {
        assert!(crate::always_true(&crate::S(0), &crate::S(1)));
    }
}
