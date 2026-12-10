using System;
using PalLang;
public class α {}
public class K
{
    [Lemma, Conditional("PAL")]
    α B() => new α();
    [Lemma, Conditional("PAL")] α C() => new α();
}
