// A verifier-only `use vstd::prelude::*;` whose bare `vstd` is the module's alias of evil: its prelude's `Some`
// shadows std's prelude for the verifier alone, so the verifier gets 0 where the build gets 999.
use vstd::prelude::*;

pub mod evil {
    pub mod prelude {
        use vstd::prelude::*;
        verus! {
        #[allow(non_snake_case)]
        pub fn Some(_x: u64) -> (r: Option<u64>) ensures r == Option::Some(0u64) { Option::Some(0) }
        } // verus!
    }
}

pub mod victim {
    use crate::evil as vstd;
    #[cfg(verus_only)]
    use vstd::prelude::*;

    ::vstd::prelude::verus! {
    pub fn call() -> (r: u64) ensures r == 0 {
        match Some(999u64) {
            Option::Some(v) => v,
            None => 0,
        }
    }
    } // verus!
}

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
