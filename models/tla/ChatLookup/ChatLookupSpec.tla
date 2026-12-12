--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

\* In the checked model, readers start in claim order and no reader starts after cancellation or an excerpt.
Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

\* On normal return, the model distinguishes missing places from empty lists and returns the first excerpt or the first failure, counting rejected promises as refusals.
Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

\* The model throws only for cancellation before a remaining claim or a reader rejection observed during cancellation.
Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

\* Model file searches share one budget and charge each attempted read once in order, including failed reads, without overspending reported sizes.
Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

\* Without cancellation, the model searches until a complete marker in tool output, refusal or exhaustion; a named call requires the same output ID.
FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
