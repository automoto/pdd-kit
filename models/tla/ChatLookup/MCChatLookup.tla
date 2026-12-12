--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
