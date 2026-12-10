static class D
{
    static string S = $"{new DateTime(2000, 1, 2):yyyy//MM//dd} {x:N2} {(a ? b : c)} {global::System.Math.PI:F3}";
    [Lemma, Conditional("PAL")]
    public static void L() {}
}
