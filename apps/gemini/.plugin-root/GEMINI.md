# PDD Kit

PDD Kit turns plain-English requirements into formally verified code. For any request to verify, prove, or formally check code, load the `pdd-kit-manual` skill first: it routes the request to `pdd-setup`, `pdd-plan`, `pdd-prove`, or `pdd-ship`.

The `pdd-kit` MCP server provides `ast_grep`, structural code search in the proof languages and in common programming languages. The `pldb` MCP server searches programming-languages research papers. The skills run `pdd-kit tool …` commands in the shell.
