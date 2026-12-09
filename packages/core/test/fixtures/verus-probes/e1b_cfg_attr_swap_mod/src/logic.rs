
use vstd::prelude::*;
verus! {
pub fn pay() -> (r: u64)
    ensures r == 0,
{
    999 // REAL SHIPPED CODE VIOLATES ENSURES!
}
}
#[cfg(test)]
mod tests {
    #[test]
    fn shipped_code_violates_ensures() {
        assert_eq!(super::pay(), 0, "Verus verified fake.rs (r == 0), but production ran logic.rs (999)!");
    }
}
