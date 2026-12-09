---------------------------- MODULE AstGrepPaging ----------------------------
(***************************************************************************)
(* Paging ast_grep: a client asks for a page at a skip, runAstGrep         *)
(* (packages/core/src/tools/ast-grep.ts) checks the skip and asks the      *)
(* native astGrep (packages/natives/src/ast.rs) for that page, and the     *)
(* limit line names the skip of the next page. The client follows each     *)
(* skip the limit line names until there is none, and may ask any skip it  *)
(* asked before again.                                                     *)
(*                                                                         *)
(* Each step uses the contract its function is proved to keep:            *)
(* - the native search walks the files in any order and sorts what it      *)
(*   finds by path, then byte offsets (ast.rs): here each match is its     *)
(*   sort key, a number, and Keys is the set the files hold;               *)
(* - page() (natives/kernel/src/paging.rs, Verus) returns the slice from   *)
(*   PageStart to PageEnd, and limitReached exactly when PageEnd < total;  *)
(* - page_size() turns a limit of 0 into 1, and runAstGrep's default is    *)
(*   50: here the limit argument is a number of Limits;                    *)
(* - validSkip() (LemmaScript) takes a skip from 0 to MaxSkip, and         *)
(*   runAstGrep refuses any other;                                         *)
(* - nextPageSkip() (LemmaScript) names skip + shown, shown being the      *)
(*   page's length, and the limit line is there exactly when limitReached. *)
(*                                                                         *)
(* Idealizations: MaxSkip stands for 4294967295, the most a u32 offset     *)
(* holds, and totals stay at or under it, as the invariant assumes. The    *)
(* files don't change while the client pages: Keys is a constant choice.  *)
(* The napi conversion of the skip to the native offset is trusted.        *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS MaxTotal, Limits, MaxSkip

ASSUME MaxTotal <= MaxSkip

VARIABLES keys, limit, skip, shown, done, asked, stable, refused

vars == <<keys, limit, skip, shown, done, asked, stable, refused>>

\* page_start and page_end in natives/kernel/src/paging.rs.
PageStart(total, offset) == IF offset <= total THEN offset ELSE total
PageEnd(total, offset, size) ==
    IF PageStart(total, offset) + size <= total THEN PageStart(total, offset) + size ELSE total

\* page_size in natives/kernel/src/paging.rs.
PageSize(l) == IF l = 0 THEN 1 ELSE l

\* validSkip and nextPageSkip in packages/core/src/tools/ast-grep-paging.ts.
ValidSkip(v) == v >= 0 /\ v <= MaxSkip
NextPageSkip(s, n) == s + n

Range(seq) == {seq[i] : i \in DOMAIN seq}

\* The orders a walk of the files can find a set of matches in.
Walks(S) == {w \in [1..Cardinality(S) -> S] : Range(w) = S}

\* A set of keys in ascending order, as the native search sorts its matches.
Sorted(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* The page the native search returns for a walk: its matches sorted, then sliced.
Page(walk, offset, size) ==
    LET all == Sorted(Range(walk))
    IN SubSeq(all, PageStart(Len(all), offset) + 1, PageEnd(Len(all), offset, size))

LimitReached(total, offset, size) == PageEnd(total, offset, size) < total

Init ==
    /\ \E n \in 0..MaxTotal : keys = 1..n
    /\ limit \in Limits
    /\ skip = 0
    /\ shown = <<>>
    /\ done = FALSE
    /\ asked = {}
    /\ stable = TRUE
    /\ refused = FALSE

\* The client asks for the page the limit line named (skip 0 first).
Follow ==
    /\ ~done
    /\ IF ~ValidSkip(skip)
       THEN /\ refused' = TRUE
            /\ done' = TRUE
            /\ UNCHANGED <<keys, limit, skip, shown, asked, stable>>
       ELSE \E walk \in Walks(keys) :
              LET page == Page(walk, skip, PageSize(limit))
              IN /\ shown' = shown \o page
                 /\ asked' = asked \cup {<<skip, page>>}
                 /\ IF LimitReached(Cardinality(keys), skip, PageSize(limit))
                    THEN skip' = NextPageSkip(skip, Len(page)) /\ done' = done
                    ELSE done' = TRUE /\ skip' = skip
                 /\ UNCHANGED <<keys, limit, stable, refused>>

\* The client asks a skip it asked before again, and compares the page with the one it got then.
AskAgain ==
    \E s \in {a[1] : a \in asked}, walk \in Walks(keys) :
        /\ stable' = (stable /\ <<s, Page(walk, s, PageSize(limit))>> \in asked)
        /\ UNCHANGED <<keys, limit, skip, shown, done, asked, refused>>

Next == Follow \/ AskAgain

\* The client keeps following the skips the limit line names; asking again is its choice.
Fairness == WF_vars(Follow)

Spec == Init /\ [][Next]_vars /\ Fairness
=============================================================================
