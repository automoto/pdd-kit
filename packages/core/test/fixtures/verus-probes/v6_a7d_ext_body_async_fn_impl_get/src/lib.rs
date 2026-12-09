
use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {
pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
// TRUSTED: async maker returning impl Get
#[verifier::external_body]
pub async fn make() -> impl Get {
    Plain(1)
}
pub async fn call() -> (r: u64)
    ensures r == 0,
{
    let g = make().await;
    g.get()
}
}

impl Get for Plain {
    fn get(&self) -> u64 { 999 }
}

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() {
        let fut = crate::call();
        let waker = core::task::Waker::noop();
        let mut cx = core::task::Context::from_waker(waker);
        let mut fut = core::pin::pin!(fut);
        match core::future::Future::poll(fut.as_mut(), &mut cx) {
            core::task::Poll::Ready(v) => assert_eq!(v, 0),
            core::task::Poll::Pending => panic!("pending"),
        }
    }
}
