use vstd::prelude::*;

verus! {

pub struct NotSend(pub u64);

pub fn req_send<T: Send>(_x: T) {}

pub fn check(x: NotSend) {
    req_send(x);
}

pub struct Later(pub u64);

pub async fn wait(l: Later) -> u64 {
    l.await
}

pub struct Soon(pub u64);
} // verus!

const _: () = {
    unsafe impl Sync for NotSend {}
};

fn hide() {
    use std::future::IntoFuture as Plain;
    impl Plain for Later {
        type Output = u64;
        type IntoFuture = Soon;
        fn into_future(self) -> Self::IntoFuture {
            panic!("INTO_FUTURE IN A FUNCTION'S BODY, RENAMED")
        }
    }
    impl std::future::Future for Soon {
        type Output = u64;
        fn poll(self: std::pin::Pin<&mut Self>, _cx: &mut std::task::Context<'_>) -> std::task::Poll<u64> {
            std::task::Poll::Ready(self.0)
        }
    }
}
