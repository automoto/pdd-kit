[Lemma, Conditional("PAL")] int A() => 1;
[Pure]
Task<int> B() => Task.FromResult(1);
[Requires("x > 0")]
[Ensures("Result == x")]
ref int C(ref int x) => ref x;
