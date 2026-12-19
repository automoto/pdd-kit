---------------------------- MODULE MCStatusPanel ----------------------------
EXTENDS StatusPanel
Intent == INSTANCE StatusPanelSpec
MainRecords == Small \cup OneFold

TypeOK ==
    /\ s.rows \in Lists /\ s.closed \in BOOLEAN /\ s.pasted \in Linked \cup {""}
    /\ s.visible.chat \in {"none", "loading", "found", "unreachable"}
    /\ s.visible.ticket \in 0..Len(s.jobs) /\ Len(s.jobs) <= MaxReads
    /\ \A t \in Linked : s.cache[t] = Empty \/ s.cache[t].card = t
    /\ \A i \in DOMAIN s.jobs : s.jobs[i].stage \in {"import", "root", "read", "done"}
    /\ s.view \in Views /\ s.expanded \subseteq Folds
    /\ s.opened \subseteq {"fold"} /\ s.expanded \cap {"fold"} \subseteq s.opened
    /\ s.plan \in Intent!Range(Plans) \cup {""} /\ s.chosen \in Intent!Range(Plans) \cup {""}
    /\ s.asked \subseteq Intent!Range(Plans) /\ Current(s) \in s.asked

PanelSelection == \A e \in Events(s) : Intent!Selection(s, e, Step(s, e))
PanelPreview == \A e \in Events(s) : Intent!Preview(s, e, Step(s, e))
PanelExit == \A e \in Events(s) : Intent!Exit(s, e, Step(s, e))
PanelCache == \A e \in Events(s) : Intent!Cache(s, e, Step(s, e))
PanelView == \A e \in Events(s) : Intent!View(s, e, Step(s, e))
PanelFold == \A e \in Events(s) : Intent!Fold(s, e, Step(s, e))
PanelReload == \A e \in Events(s) : Intent!Reload(s, e, Step(s, e))
PanelOtherFolds == \A e \in Events(s) : Intent!OtherFolds(s, e, Step(s, e))
PanelTabs == \A e \in Events(s) : Intent!Tabs(s, e, Step(s, e))
=============================================================================
