------------------------- MODULE AstGrepPagingSpec -------------------------
(***************************************************************************)
(* What paging ast_grep must guarantee, stated over the variables of       *)
(* AstGrepPaging. Its words:                                               *)
(* - "every match" is each key the files hold, and "in order" is the       *)
(*   native search's order, ascending keys;                                *)
(* - "shows" is the pages the client got from the skips the limit line     *)
(*   named, one after the other: shown;                                    *)
(* - "a skip the limit line names" is skip, once the first page is shown;  *)
(* - a skip asked "again" gives the same page: stable.                     *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS MaxSkip

VARIABLES keys, limit, skip, shown, done, asked, stable, refused

Ascending(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295
ExactlyOnceInOrder ==
    /\ Len(shown) <= Cardinality(keys)
    /\ shown = SubSeq(Ascending(keys), 1, Len(shown))
    /\ done /\ ~refused => Len(shown) = Cardinality(keys)

\* Asking a skip again shows the page it showed before.
StableCursor == stable

\* Every skip the limit line names is one the skip rule takes, so paging never stops on a refusal.
NamedSkipTaken == ~refused /\ skip <= MaxSkip

\* Following the skips the limit line names comes to a page without one.
PagingEnds == <>done
=============================================================================
