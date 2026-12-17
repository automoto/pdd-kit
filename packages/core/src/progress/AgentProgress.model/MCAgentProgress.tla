-------------------------- MODULE MCAgentProgress --------------------------
EXTENDS AgentProgress

Intended == INSTANCE AgentProgressSpec
StatusRefresh == Intended!StatusRefresh
HookChange == Intended!HookChange
=============================================================================
