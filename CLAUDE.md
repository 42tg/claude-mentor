# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Purpose

claude-mentor turns any SKILL.md into a hands-on, interactive learning session in the terminal. A learner picks a skill (e.g. learning Jujutsu version control), and an AI tutor guides them step by step through real commands on their real repository — explaining output, answering questions, and never rushing ahead. The learner drives; the tutor teaches.

The tool is skill-agnostic. The tutorial content, scenarios, and teaching style come entirely from the SKILL.md file. The CLI itself knows nothing about the subject being taught — it just provides the interactive loop, command execution, and tutor guidance injection that make the learning experience work.

## Commands

```bash
bun test                          # Run all tests
bun test tests/tools.test.ts      # Run a single test file
bun src/index.ts <skill-name>     # Run the CLI locally
```

Package manager is pnpm (`pnpm install`), runtime is Bun. Tests use `bun:test`.

## Architecture

claude-mentor is a CLI tool that creates interactive, hands-on learning sessions powered by the Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`). Users pick a "skill" (a SKILL.md file defining scenarios and teaching steps), and the tool starts a REPL where they chat with an AI tutor that can also execute shell commands and edit files on their behalf.

### Data flow

1. **Skill resolution** (`skill-resolver.ts`) — Resolves a skill name to a SKILL.md path, searching `<cwd>/.claude/skills/<name>/SKILL.md`, then `~/.claude/skills/<name>/SKILL.md`, then treating the argument as a direct path.

2. **System prompt** (`conversation.ts: buildSystemPrompt`) — Wraps the skill markdown into a tutor-role system prompt with teaching methodology instructions.

3. **REPL loop** (`index.ts`) — Reads user input via the terminal, classifies it (`input-parser.ts`), and either:
   - `!command` → executes via PTY (`tools.ts: executeCommand`), shows colored output to user, sends clean text + tutor guidance injection to Claude
   - plain text → sends directly as a conversation turn
   - `quit`/`exit` → ends session

4. **Conversation turns** (`conversation.ts: runTurn`) — Calls the Agent SDK's `query()` with streaming enabled. On first turn, sends system prompt + cwd + allowed tools. On subsequent turns, resumes the session by ID. Hooks inject tutor guidance after Bash/Write/Edit tool uses.

5. **Tutor guidance injections** (`injection.ts`) — Hidden instructions appended after tool results that steer Claude to show complete output, annotate key lines, explain concepts, and advance to the next step.

### Key design decisions

- Shell commands run through `script` (the Unix utility) to allocate a PTY, preserving ANSI colors in output. The colored output is shown to the user; a stripped version goes to Claude.
- The Agent SDK session is resumed by ID across turns, so the full conversation context is maintained server-side without local message history.
- Hooks (`buildHooks` in conversation.ts) inject guidance via `PostToolUse` events when Claude autonomously uses Bash or Write/Edit tools during a session.
