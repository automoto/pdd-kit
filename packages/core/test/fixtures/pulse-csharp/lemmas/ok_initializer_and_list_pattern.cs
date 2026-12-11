using System.Collections.Generic;
public class K
{
    public Dictionary<int, int> D() { int k = 1; return new() { [k] = 1 }; }
    public int S(int[] x) => x switch { [var a] => a, _ => 0 };
    [Lemma, Conditional("PAL")] public static void L() {}
}
