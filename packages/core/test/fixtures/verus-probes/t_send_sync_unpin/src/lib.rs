use vstd::prelude::*;
use std::marker::PhantomPinned;
verus! {
pub struct NotSend(*const u8);
pub fn req_send<T: Send>(_x: T) {}
pub fn req_sync<T: Sync>(_x: T) {}
pub fn req_unpin<T: Unpin>(_x: T) {}
pub fn check(x: NotSend) {
    req_send(x);
}
}
unsafe impl Send for NotSend {}
unsafe impl Sync for NotSend {}
