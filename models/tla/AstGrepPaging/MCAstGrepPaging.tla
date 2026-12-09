-------------------------- MODULE MCAstGrepPaging --------------------------
EXTENDS AstGrepPaging

TypeOK ==
    /\ keys \in SUBSET (1..MaxTotal)
    /\ limit \in Limits
    /\ skip \in 0..MaxSkip + MaxTotal
    /\ shown \in Seq(1..MaxTotal)
    /\ done \in BOOLEAN /\ stable \in BOOLEAN /\ refused \in BOOLEAN

Intended == INSTANCE AstGrepPagingSpec

ExactlyOnceInOrder == Intended!ExactlyOnceInOrder
StableCursor == Intended!StableCursor
NamedSkipTaken == Intended!NamedSkipTaken
PagingEnds == Intended!PagingEnds
=============================================================================
