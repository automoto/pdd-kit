use vstd::prelude::*;
use crate::increment_spec::increment;

verus! {

pub fn spot_increment_three() {
    let result = increment(3);
    assert(result == 4);
}

}
