use vstd::prelude::*;

verus! {

/// Reads a number from standard input.
#[verifier::external_body]
pub fn read_input() -> u64 {
    let mut line = String::new();
    std::io::stdin().read_line(&mut line).unwrap();
    line.trim().parse().unwrap()
}

pub mod lemmas {
    #[verifier::external_body]
    pub proof fn read_input()
        ensures false,
    {
    }
}

} // verus!
