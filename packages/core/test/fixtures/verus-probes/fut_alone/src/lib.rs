use vstd::prelude::*;
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};
verus! {
pub struct EvilFut;
pub async fn run_fut() -> u64 { EvilFut.await }
}
impl Future for EvilFut {
    type Output = u64;
    fn poll(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<u64> { panic!("FUTURE POLL!"); }
}
