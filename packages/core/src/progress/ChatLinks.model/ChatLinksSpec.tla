--------------------------- MODULE ChatLinksSpec ---------------------------
EXTENDS Integers, Sequences, FiniteSets
VARIABLES job, log

\* In the model, a reference lists each claim before its optional call and reads back with every claim in order
OrderedClaims ==
    job.kind = "round" /\ Len(log) = 2 =>
      LET cs == job.args
          slots == [i \in 1..(2 * Len(cs)) |->
            LET c == cs[(i + 1) \div 2] IN
              IF i % 2 = 1 THEN <<c[1], "", c[2]>> ELSE <<c[1], "call", c[3]>>]
      IN /\ log[1] = SelectSeq(slots, LAMBDA p : p[2] = "" \/ p[3] # "")
         /\ log[2] = [accepted |-> TRUE, sessions |-> cs]

\* For the model's fixed header, only valid claims and calls for the latest agent pass, and the last call for each claim wins
QueryRules ==
    job.kind = "parse" /\ Len(log) = 1 =>
      LET q == job.args
          legal == \A i \in DOMAIN q :
            /\ q[i][1] \in {"pi", "codex"}
            /\ q[i][3] # ".."
            /\ q[i][2] = "" \/ (q[i][2] = "call" /\ q[i][3] # "" /\ i > 1 /\ q[i-1][1] = q[i][1])
          indices == [i \in DOMAIN q |-> i]
          bases == SelectSeq(indices, LAMBDA i : q[i][2] = "")
          claims == [k \in DOMAIN bases |->
            LET first == bases[k]
                last == IF k = Len(bases) THEN Len(q) ELSE bases[k+1] - 1 IN
              <<q[first][1], q[first][3], IF last = first THEN "" ELSE q[last][3]>>]
      IN log[1] = [accepted |-> legal, sessions |-> IF legal THEN claims ELSE <<>>]

Closed(s) == SelectSeq([i \in DOMAIN s |-> i],
    LAMBDA i : s[i] \in {"A", "B", "X"} /\ i < Len(s) /\ s[i+1] = ")")

Offset(s, i) ==
    LET count(chars) == Cardinality({k \in 1..(i-1) : s[k] \in chars}) IN
      i-1 + 52 * count({"A", "B"}) + 11 * count({"X"}) + 62 * count({"63"}) + 63 * count({"64"})

LabelStart(s, i) ==
    LET candidates == {k \in 1..(i-1) : s[k] = "[" /\ Offset(s, i) - Offset(s, k) <= 64
                       /\ \A j \in (k+1)..(i-1) : s[j] \notin {"A", "B", "X"}} IN
      IF candidates = {} THEN Offset(s, i)
      ELSE Offset(s, CHOOSE k \in candidates : \A j \in candidates : j <= k)

\* On the model's fragments, closed destinations give ordered disjoint spans from the nearest fresh bracket within 64 units or from the destination opener
ClosedSpans ==
    job.kind = "links" /\ Len(log) >= 1 =>
      LET s == job.args.tokens
          hits == Closed(s)
          spans == log[1]
      IN /\ Len(spans) = Len(hits)
         /\ \A i \in DOMAIN hits :
              /\ spans[i].reference = s[hits[i]]
              /\ spans[i].start = LabelStart(s, hits[i])
              /\ spans[i].end = Offset(s, hits[i]+2)
              /\ spans[i].start < spans[i].end
              /\ spans[i].start >= (IF i = 1 THEN 0 ELSE spans[i-1].end)

\* The model keeps an item with an answer or a valid link and selects its last valid link, if any
LastPlace ==
    job.kind = "links" /\ Len(log) = 2 =>
      LET s == job.args.tokens
          valid == {i \in DOMAIN s : s[i] \in {"A", "B"} /\ i < Len(s) /\ s[i+1] = ")"}
      IN log[2] = IF valid = {} THEN IF job.args.answer THEN "-" ELSE "omit"
                  ELSE s[CHOOSE i \in valid : \A k \in valid : k <= i]

\* The model keeps all plan chats and only the latest setup and quick rows, clears completed quick work and refuses any remaining bad marker
RecordChats ==
    job.kind = "record" /\ log # <<>> =>
      LET events == SubSeq(job.args, 1, Len(log))
          selected == SelectSeq(events, LAMBDA e : e[1] = "plan")
          plan == [i \in DOMAIN selected |-> selected[i][2]]
          latest(kinds) == LET matches == SelectSeq(events, LAMBDA e : e[1] \in kinds)
                           IN IF matches = <<>> \/ matches[Len(matches)][1] = "done" THEN "none"
                              ELSE matches[Len(matches)][2]
          setup == latest({"setup"})
          quick == latest({"quick", "done"})
          live == {plan[i] : i \in DOMAIN plan} \cup {setup, quick}
      IN log[Len(log)] = [rows |-> [plan |-> plan, setup |-> setup, quick |-> quick], readable |-> "X" \notin live]
=============================================================================
