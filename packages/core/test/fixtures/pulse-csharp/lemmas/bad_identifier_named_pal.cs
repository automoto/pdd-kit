static class C
{
    const string __PAL__ = "DEBUG";
    [Lemma, Conditional(__PAL__)]
    public static void L() {}
}
