use vstd::prelude::*;

verus! {
// TRUSTED: an IP address is opaque to the proofs
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExIpAddr(std::net::IpAddr);
} // verus!
