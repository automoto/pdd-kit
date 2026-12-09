use vstd::prelude::*;

verus! {
// TRUSTED: an IP address is opaque to the proofs
#[spoof_macro::switch_helper_on_trusted]
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExIpAddr(std::net::IpAddr);
} // verus!
