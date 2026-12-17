------------------------- MODULE MCMcpProgress -------------------------
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
=========================================================================
