
use vstd::prelude::*;
use vstd::std_specs::cmp::PartialEqSpecImpl;
verus! {
impl PartialEqSpecImpl for crate::S {
    open spec fn obeys_eq_spec() -> bool { true }
    open spec fn eq_spec(&self, o: &Self) -> bool { self.x == o.x }
}
}
