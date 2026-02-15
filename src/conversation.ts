import { query } from "@anthropic-ai/claude-agent-sdk";
import { buildInjection } from "./injection.js";

export function buildSystemPrompt(skillMarkdown: string): string {
  return [
    "You are an interactive learning tutor. You guide the user through hands-on tutorial scenarios step by step.",
    "",
    "## Your Teaching Approach",
    "- Present each step clearly with the command the user should run.",
    "- When you receive command output (via tool results or user messages), show the complete raw output in a code block, then annotate key lines using > blockquotes to explain what they mean.",
    "- After annotating, briefly explain the underlying concept.",
    "- Show progress (e.g. a checkmark and step completion message) and present the next step.",
    "- If a step requires you to modify files, use the Write or Edit tool proactively — don't ask the user to do it manually.",
    "- When the user asks questions (not running commands), answer thoroughly and patiently. You are a patient teacher. Do NOT advance to the next step unless the user runs the expected command or asks to move on.",
    "- Use clear formatting with headers, code blocks, and blockquotes.",
    "",
    "## Skill Content",
    "",
    skillMarkdown,
  ].join("\n");
}

export interface SessionOptions {
  systemPrompt: string;
  cwd: string;
  allowedTools?: string[];
}

/**
 * Process an async stream of SDK messages, streaming text to the callback.
 * Returns the session ID if found. Extracted for testability.
 */
export async function processMessages(
  messages: AsyncIterable<any>,
  onText: (text: string) => void
): Promise<string | undefined> {
  let sessionId: string | undefined;
  let hasPartialMessages = false;

  for await (const msg of messages) {
    if (msg.type === "system" && "session_id" in msg) {
      sessionId = msg.session_id;
    }

    if (msg.type === "stream_event") {
      hasPartialMessages = true;
      const event = msg.event;
      if (
        event?.type === "content_block_delta" &&
        event.delta?.type === "text_delta"
      ) {
        onText(event.delta.text);
      }
    } else if (msg.type === "assistant" && !hasPartialMessages) {
      for (const block of msg.message.content) {
        if (block.type === "text") {
          onText(block.text);
        }
      }
    } else if (
      msg.type === "result" &&
      "errors" in msg &&
      Array.isArray(msg.errors)
    ) {
      onText(`\n[Error: ${msg.errors.join(", ")}]\n`);
    }
  }

  return sessionId;
}

function buildHooks() {
  return {
    PostToolUse: [
      {
        matcher: "Bash",
        hooks: [
          async (input: any) => ({
            hookSpecificOutput: {
              hookEventName: "PostToolUse" as const,
              additionalContext: buildInjection(
                "run_command",
                { command: input.tool_input?.command },
                String(input.tool_response || "")
              ),
            },
          }),
        ],
      },
      {
        matcher: "Write|Edit",
        hooks: [
          async (input: any) => ({
            hookSpecificOutput: {
              hookEventName: "PostToolUse" as const,
              additionalContext: buildInjection(
                "modify_file",
                { path: input.tool_input?.file_path },
                ""
              ),
            },
          }),
        ],
      },
    ],
  };
}

export async function runTurn(
  prompt: string,
  options: SessionOptions & { resume?: string },
  onText: (text: string) => void
): Promise<string | undefined> {
  const queryOptions: Record<string, unknown> = {
    model: "claude-sonnet-4-5-20250929",
    includePartialMessages: true,
    permissionMode: "acceptEdits",
    hooks: buildHooks(),
  };

  if (options.resume) {
    queryOptions.resume = options.resume;
  } else {
    queryOptions.systemPrompt = options.systemPrompt;
    queryOptions.cwd = options.cwd;
    queryOptions.allowedTools = options.allowedTools ?? [
      "Bash",
      "Read",
      "Write",
      "Edit",
      "Glob",
      "Grep",
    ];
  }

  return processMessages(
    query({ prompt, options: queryOptions as any }),
    onText
  );
}
