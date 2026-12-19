-------------------------- MODULE MCFilePreview --------------------------
EXTENDS FilePreview
Intent == INSTANCE FilePreviewSpec

TypeOK ==
    /\ s.selected \in 1..2 /\ s.closed \in BOOLEAN /\ s.dispatched \in BOOLEAN
    /\ Len(s.lists) <= MaxLists /\ Len(s.reads) <= MaxReads
    /\ s.open \in 0..Len(s.lists) /\ s.reading \in 0..Len(s.reads) /\ s.editor \in 0..Len(s.reads)
    /\ \A i \in DOMAIN s.lists : s.lists[i].target \in 1..2 /\ s.lists[i].pending \in BOOLEAN
    /\ \A i \in DOMAIN s.reads : s.reads[i].open \in DOMAIN s.lists /\ s.reads[i].pending \in BOOLEAN
Selection == Intent!Cursor(s)
OnlyOwner == Intent!Ownership(s)
EditorKeepsPath == Intent!EditorTarget(s)
EditorKeypress == [][Intent!Captured(s, s')]_s
ChosenFile == [][Intent!OpensSelected(s, s')]_s
ClosedStaysClosed == [][Intent!NoResurrection(s, s')]_s
NoListRollback == [][Intent!NewestWins(s, s')]_s
VisibleRollback == [][Intent!Visible(s, s')]_s
LatestResponse == [][Intent!Latest(s, s')]_s
KeepSelection == [][Intent!Preserved(s, s')]_s
=============================================================================
