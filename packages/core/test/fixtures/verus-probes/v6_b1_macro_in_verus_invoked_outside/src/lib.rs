
use vstd::prelude::*;

verus! {
pub struct Later(pub u64);
pub async fn wait(l: Later) -> u64 {
    l.await
}

macro_rules! mk_into_fut {
    ($t:ty) => {
        impl core::future::IntoFuture for $t {
            type Output = u64;
            type IntoFuture = Soon;
            fn into_future(self) -> Self::IntoFuture {
                panic!("MACRO IN VERUS INVOKED OUTSIDE!")
            }
        }
    };
}
pub struct Soon(pub u64);
}

mk_into_fut!(Later);

impl core::future::Future for Soon {
    type Output = u64;
    fn poll(self: core::pin::Pin<&mut Self>, _cx: &mut core::task::Context<'_>) -> core::task::Poll<u64> {
        core::task::Poll::Ready(self.0)
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn boom() {
        let fut = crate::wait(crate::Later(1));
        let waker = core::task::Waker::noop();
        let mut cx = core::task::Context::from_waker(waker);
        let mut fut = core::pin::pin!(fut);
        let _ = core::future::Future::poll(fut.as_mut(), &mut cx);
    }
}
