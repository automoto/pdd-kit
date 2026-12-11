using System;
public static class K
{
    [Obsolete] public static Action F = [
        Lemma] () => {};

    [Obsolete(
        "x")] public static Action G = [
        Lemma] () => {};
}
