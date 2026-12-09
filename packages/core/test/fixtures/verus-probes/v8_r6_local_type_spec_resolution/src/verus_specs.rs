use vstd::prelude::*;

verus! {
// TRUSTED: an IP address is opaque to the proofs
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExIpAddr(std::net::IpAddr);

// TRUSTED: is_ipv4 only reads the address
pub assume_specification[ std::net::IpAddr::is_ipv4 ](a: &std::net::IpAddr) -> bool;

// TRUSTED: a token is opaque to the proofs
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExToken(crate::Token);

impl View for crate::Token {
    type V = int;
    uninterp spec fn view(&self) -> int;
}
} // verus!
