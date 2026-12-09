use vstd::prelude::*;

verus! {
    #[cfg(not(test))]
    #[derive(PartialEq)]
    pub enum Kind { A, B }

    #[cfg(test)]
    pub enum Kind { A, B }

    pub fn one() -> (r: u64) ensures r == 1 { 1 }
}

#[cfg(test)]
impl Kind {
    pub fn label(&self) -> &'static str { "kind" }
}

#[cfg(test)]
impl PartialEq for Kind {
    fn eq(&self, other: &Self) -> bool { matches!((self, other), (Self::A, Self::A) | (Self::B, Self::B)) }
}

#[cfg(test)]
mod spots {
    use super::*;
    use vstd::pervasive::runtime_assert;
    verus! {
        /// pdd_spot: one is one.
        #[test]
        fn spot_one() { runtime_assert(one() == 1); }
    }
}
