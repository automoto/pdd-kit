public static class K
{
#if A
    static int[] X = [
#else
    static int[] X = [1,
#endif
        2];
    [Lemma]
    public static void B() {}
}
