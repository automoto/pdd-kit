-------------------------- MODULE StatusPanelSpec ---------------------------
EXTENDS Integers, Sequences
CONSTANT Plans

Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)

\* Arrows stop at list ends and reloads keep a surviving key or select the last step that isn't a move back, then the first answer if no step remains.
Selection(p, e, q) ==
    /\ q.rows = (IF ~p.closed /\ e[1] = "load" THEN Shows(e[2], p.expanded) ELSE p.rows)
    /\ IF p.closed THEN q.selected = p.selected
       ELSE IF q.rows = <<>> THEN q.selected = ""
       ELSE LET i == Point(q.rows, q.selected)
                old == At(q.rows, p.selected)
            IN /\ At(q.rows, q.selected) # {}
               /\ IF old = {} THEN
                      IF \A j \in DOMAIN q.rows : q.rows[j] \in Answers \cup Moves THEN i = 1
                      ELSE q.rows[i] \notin Answers \cup Moves /\ (\A j \in DOMAIN q.rows : j > i => q.rows[j] \in Answers \cup Moves)
                  ELSE IF p.target = "" /\ e[1] \in {"up", "down"} THEN
                      LET j == Point(p.rows, p.selected)
                          next == IF e[1] = "up" THEN j - 1 ELSE j + 1
                      IN i = (IF next \in DOMAIN p.rows THEN next ELSE j)
                  ELSE q.selected = p.selected

\* Enter opens the selected recording even on a reused key, and only that preview's read can change its chat before Escape returns to the list.
Preview(p, e, q) ==
    /\ q.visible.card = q.target
    /\ IF p.target = "" /\ p.selected # "" /\ p.selected \notin Folds /\ e[1] = "enter" THEN
           LET t == p.rows[Point(p.rows, p.selected)]
           IN /\ q.target = t
              /\ IF t \notin Places THEN q.visible.chat = "unreachable" /\ q.visible.ticket = 0
                 ELSE IF p.cache[t].chat \in {"none", "loading"} THEN
                     q.visible.chat = "loading" /\ q.visible.ticket = Len(p.jobs) + 1
                 ELSE q.visible = p.cache[t]
       ELSE IF e[1] = "esc" THEN q.target = "" /\ q.visible.chat = "none" /\ q.visible.ticket = 0
       ELSE /\ q.target = p.target
            /\ IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ e[2] = p.visible.ticket THEN
                   q.visible.chat = e[1] /\ q.visible.ticket = 0
               ELSE q.visible = p.visible

\* Only p in a linked preview pastes its link on close, and callbacks after disposal leave the display and cache unchanged.
Exit(p, e, q) ==
    LET paste == e[1] = "p" /\ p.target \in Places
    IN /\ q.pasted = (IF paste THEN p.target ELSE p.pasted)
       /\ (q.closed <=> p.closed \/ paste \/ e[1] = "dispose" \/ (e[1] = "esc" /\ p.target = ""))
       /\ (p.closed => <<q.rows, q.selected, q.visible, q.cache, q.view, q.expanded, q.plan, q.chosen>> = <<p.rows, p.selected, p.visible, p.cache, p.view, p.expanded, p.plan, p.chosen>>)

Latest(p, t, i) ==
    /\ p.jobs[i].target = t
    /\ \A j \in DOMAIN p.jobs : j > i => p.jobs[j].target # t

\* Only the latest opening that starts a search for a recording can save its result, even while another recording is open.
Cache(p, e, q) ==
    /\ (e[1] = "import" => (q.jobs[e[2]].stage = "root" <=> ~p.closed /\ p.visible.ticket = e[2]))
    /\ (e[1] = "root" => q.jobs[e[2]].stage = "read")
    /\ \A t \in Places :
        IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ Latest(p, t, e[2]) THEN
            q.cache[t] = [card |-> t, chat |-> e[1], ticket |-> 0]
        ELSE IF Len(q.jobs) > Len(p.jobs) /\ q.target = t THEN q.cache[t] = q.visible
        ELSE q.cache[t] = p.cache[t]

\* Switching view with g, either way, keeps the same item selected and changes nothing else.
View(p, e, q) ==
    IF e[1] = "g" THEN q = (IF p.target = "" THEN [p EXCEPT !.view = Other(p.view)] ELSE p)
    ELSE q.view = p.view

\* Enter on a +N earlier row opens or folds its earlier moves back, opens no preview and keeps the selection on that row.
Fold(p, e, q) ==
    IF p.target = "" /\ p.selected \in Folds /\ e[1] = "enter" THEN
        /\ q.expanded = (IF p.selected \in p.expanded THEN p.expanded \ {p.selected} ELSE p.expanded \cup {p.selected})
        /\ q.selected = p.selected /\ q.target = "" /\ q.visible = p.visible /\ q.jobs = p.jobs
    ELSE q.expanded = p.expanded

\* The newest load shows a +N earlier row's earlier moves exactly when the fold is open, and a load that a newer one superseded shows nothing.
Reload(p, e, q) ==
    /\ q.opened = p.opened \cup (q.expanded \cap {"fold"})
    /\ (e[1] = "stale" => e[3] \subseteq p.opened /\ q = p)
    /\ (e[1] = "load" /\ ~p.closed =>
          \A f \in Folds \cap Range(q.rows) : Folded(f)[1] \in Range(q.rows) <=> f \in q.expanded)

\* Enter on one +N earlier row leaves every other fold open or folded as it was.
OtherFolds(p, e, q) ==
    \A f \in Folds : (f \in q.expanded <=> f \in p.expanded) \/ (p.target = "" /\ p.selected = f /\ e[1] = "enter")

\* Tab in the list chooses the plan after the one chosen last, or after the one shown, and only the newest load shows a plan: the one chosen, or the active one before any Tab.
Tabs(p, e, q) ==
    /\ q.chosen = (IF e[1] = "tab" /\ p.target = "" /\ p.plan # "" /\ Len(Plans) > 1 THEN After(IF p.chosen = "" THEN p.plan ELSE p.chosen) ELSE p.chosen)
    /\ q.plan = (IF p.closed \/ e[1] # "load" THEN p.plan ELSE IF ~Planned(e[2]) THEN "" ELSE IF p.chosen = "" THEN Plans[1] ELSE p.chosen)
=============================================================================
