//! The crate's one spec module, compiled only by the verifier.
use vstd::prelude::*;

verus! {
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExIpAddr(std::net::IpAddr);

pub assume_specification[ std::net::IpAddr::is_ipv4 ](a: &std::net::IpAddr) -> bool;

pub proof fn ip_known(ip: std::net::IpAddr) {}

} // verus!
