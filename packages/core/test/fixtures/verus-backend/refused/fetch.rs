pub fn fetch() -> u64 {
    let pending = async { 1u64 }; // fake-verus: Verus does not currently support coroutine types
    drop(pending);
    0
}
