
use vstd::prelude::*;
verus! {
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
pub struct V;
pub struct Later(pub u64);
pub async fn wait(l: Later) -> u64 { l.await }
impl Get for V { fn get(&self) -> u64 { 0 } } #[cfg_attr(verus_keep_ghost, verifier::external)] impl core::future::IntoFuture for Later { type Output = u64; type IntoFuture = Soon; fn into_future(self) -> Self::IntoFuture { panic!("SAME LINE INTO_FUTURE BYPASS!"); } }
pub struct Soon(pub u64);
}
impl core::future::Future for Soon {
    type Output = u64;
    fn poll(self: core::pin::Pin<&mut Self>, _cx: &mut core::task::Context<'_>) -> core::task::Poll<u64> {
        core::task::Poll::Ready(self.0)
    }
}
#[cfg(test)] mod tests {
    #[test] fn boom() {
        let mut fut = core::pin::pin!(crate::wait(crate::Later(1)));
        let mut cx = core::task::Context::from_waker(core::task::Waker::noop());
        let _ = core::future::Future::poll(fut.as_mut(), &mut cx);
    }
}
