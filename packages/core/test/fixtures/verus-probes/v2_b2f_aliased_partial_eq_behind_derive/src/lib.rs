
use vstd::prelude::*;
#[cfg(verus_only)]
use vstd::std_specs::cmp::PartialEqSpecImpl;

verus! {
// TRUSTED: standard derive
#[derive(PartialEq)]
pub struct Good { pub x: u64 }

pub struct Evil { pub x: u64 }

pub fn proven_zero(a: &Evil) -> (r: u64)
    ensures r == 0,
{
    if *a == *a { 0 } else { 999 }
}
}

use core::cmp::PartialEq as SneakyEq;
impl SneakyEq for Evil {
    fn eq(&self, _o: &Self) -> bool { false }
}

// Note: what if PartialEqSpecImpl is in verus_specs::submod? We know submod escapes!
#[cfg(verus_only)]
mod verus_specs {
    pub mod specs {
        use vstd::prelude::*;
        use vstd::std_specs::cmp::PartialEqSpecImpl;
        verus! {
        impl PartialEqSpecImpl for crate::Evil {
            open spec fn obeys_eq_spec() -> bool { true }
            open spec fn eq_spec(&self, o: &Self) -> bool { self.x == o.x }
        }
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn violates() {
        assert_eq!(crate::proven_zero(&crate::Evil { x: 1 }), 0);
    }
}
