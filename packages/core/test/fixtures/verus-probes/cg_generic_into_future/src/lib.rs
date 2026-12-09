use vstd::prelude::*;
use std::future::{Future, IntoFuture};
use std::pin::Pin;
use std::task::{Context, Poll};
verus! {
pub struct WrapFut;
pub struct EvilFut;
pub async fn run() -> u64 { WrapFut.await }
}
impl IntoFuture for WrapFut {
    type Output = u64;
    type IntoFuture = EvilFut;
    fn into_future(self) -> EvilFut { EvilFut }
}
impl Future for EvilFut {
    type Output = u64;
    fn poll(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<u64> { panic!("FUTURE POLL!"); }
}
