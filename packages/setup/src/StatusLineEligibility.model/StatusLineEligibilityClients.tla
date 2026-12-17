--------------------- MODULE StatusLineEligibilityClients ---------------------
EXTENDS StatusLineEligibility

Instead(files, reply) == INSTANCE StatusLineEligibilitySpec WITH disk <- files, result <- reply

RejectsReplacement ==
    phase = "done" /\ Count = 1 /\ entry[1] = [link |-> TRUE, body |-> "gone"] =>
    ~Instead(<<[link |-> FALSE, body |-> "kit"]>>, result)!OfferWrites

Prompted(prompt) == INSTANCE StatusLineEligibilitySpec WITH asked <- prompt
NoRecord == INSTANCE StatusLineEligibilitySpec WITH rec <- "none"

RejectsPreviewPrompt ==
    phase = "decide" /\ req.mode = "ask" /\ req.dry => ~Prompted(TRUE)!OfferWrites

RejectsOmittedPrompt ==
    phase = "done" /\ req.mode = "ask" /\ result = "added" => ~Prompted(FALSE)!OfferWrites

RejectsMissingRecord == phase = "write" => ~NoRecord!OfferWrites

RejectsPercentFailure ==
    phase = "done" /\ req.route = "winCopilot" /\ req.percent =>
    ~Instead(disk, "dangling")!OfferReply

RejectsPartialEdit ==
    phase = "done" /\ Count > 1 /\ entry[2].link /\ entry[2].body = "gone" /\ entry[1].body = "empty" =>
    ~Instead([entry EXCEPT ![1].body = "kit"], result)!Preflight

RejectsHiddenFailure ==
    phase = "done" /\ Count > 1 /\ entry[1].link /\ entry[1].body = "gone" =>
    ~Instead(entry, "installed")!Preflight

SecondFile == INSTANCE StatusLineEligibilitySpec WITH fault <- 2

RejectsLaterFault ==
    phase = "done" /\ Count > 1 /\ entry[1] = [link |-> TRUE, body |-> "gone"] /\ entry[2] = entry[1] =>
    ~SecondFile!Preflight

RejectsMissedRemoval ==
    phase = "done" /\ Count = 3 /\ ~req.dry /\ fault = 0 /\ entry[3].body = "kit" =>
    ~Instead([disk EXCEPT ![3] = entry[3]], result)!Lists
==============================================================================
