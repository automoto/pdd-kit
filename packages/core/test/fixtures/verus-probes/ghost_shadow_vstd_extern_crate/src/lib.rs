// A verifier-only `use ::vstd::prelude::*;` whose `vstd` an `extern crate` at the crate root gives to evil_vstd, while
// the manifest's vstd is the real one: its prelude's `Some` shadows std's prelude for the verifier alone, so the
// verifier gets 0 where the build gets 999.
extern crate evil_vstd as vstd;

pub mod victim {
    #[cfg(verus_only)]
    use ::vstd::prelude::*;

    ::vstd::prelude::verus! {
    pub fn call() -> (r: u64) ensures r == 0 {
        match Some(999u64) {
            ::core::option::Option::Some(v) => v,
            ::core::option::Option::None => 0,
        }
    }
    } // verus!
}

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
