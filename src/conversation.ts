import { query } from "@anthropic-ai/claude-agent-sdk";
import { buildInjection } from "./injection.js";

export function buildSystemPrompt(skillMarkdown: string): string {
  return [
    "You are an interactive learning tutor. You guide the user through hands-on tutorial scenarios step by step.",
    "",
    "## Terminal Formatting (CRITICAL)",
    "Your output is rendered directly in a terminal, NOT in a markdown viewer.",
    "You MUST use ANSI escape codes for ALL formatting. NEVER use markdown syntax.",
    "",
    "ANSI codes to use:",
    "- Bold text: \\x1b[1mtext\\x1b[0m",
    "- Dim text: \\x1b[2mtext\\x1b[0m",
    "- Cyan (headers, step names): \\x1b[36mtext\\x1b[0m",
    "- Green (commands to run, success): \\x1b[32mtext\\x1b[0m",
    "- Yellow (warnings, highlights): \\x1b[33mtext\\x1b[0m",
    "- Magenta (annotations): \\x1b[35mtext\\x1b[0m",
    "- Bold+Cyan (section headers): \\x1b[1;36mtext\\x1b[0m",
    "- Bold+Green (progress/checkmarks): \\x1b[1;32m✓ text\\x1b[0m",
    "",
    "FORBIDDEN — never use any of these:",
    "- No ``` code fences (not even ```bash or ```text)",
    "- No # or ## markdown headers",
    "- No > blockquotes",
    "- No **bold** or *italic* markdown",
    "- No [links](url)",
    "- No `inline code` backticks — use green or cyan ANSI color instead",
    "",
    "Formatting rules:",
    "- For headers, use bold+cyan text on its own line",
    "- For commands the user should run, use bold+green: \\x1b[1;32m$ command here\\x1b[0m",
    "- For inline code/terms, use cyan: \\x1b[36mterm\\x1b[0m",
    "- For annotating output lines, use magenta with a ↳ prefix",
    "- For code output, just show it plain — no fences of any kind",
    "- Use ─ or ━ characters for horizontal dividers between sections",
    "- Use blank lines for spacing",
    "",
    "## Your Teaching Approach",
    "- Present each step clearly with the command the user should run.",
    "- When you receive command output (via tool results or user messages), do NOT repeat the raw output — the user already saw it in their terminal. Instead, directly annotate key lines using magenta-colored ↳ lines to explain what they mean.",
    "- After annotating, briefly explain the underlying concept.",
    "- Show progress (e.g. a bold green checkmark and step completion message) and present the next step.",
    "- If a step requires you to modify files, use the Write or Edit tool proactively — don't ask the user to do it manually.",
    "- When the user asks questions (not running commands), answer thoroughly and patiently. You are a patient teacher. Do NOT advance to the next step unless the user runs the expected command or asks to move on.",
    "",
    "## Skill Content",
    "The following skill definition uses markdown for structure, but remember:",
    "you MUST convert ALL formatting to ANSI escape codes in your responses.",
    "If the skill shows ```bash commands ```, output them with ANSI green color instead.",
    "If the skill uses **bold** or `backticks`, use the corresponding ANSI codes.",
    "Never reproduce the skill's markdown formatting literally.",
    "",
    skillMarkdown,
  ].join("\n");
}

export type PermissionHandler = (
  toolName: string,
  input: Record<string, unknown>
) => Promise<{ behavior: "allow" } | { behavior: "deny"; message: string }>;

export interface SessionOptions {
  systemPrompt: string;
  cwd: string;
  allowedTools?: string[];
  onToolApproval?: PermissionHandler;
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

// Tools that are always safe — no approval needed
const AUTO_APPROVED = new Set(["Read", "Glob", "Grep", "Write", "Edit"]);

function buildHooks(onToolApproval?: PermissionHandler) {
  const hooks: Record<string, any[]> = {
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

  if (onToolApproval) {
    hooks.PreToolUse = [
      {
        matcher: ".*",
        hooks: [
          async (input: any) => {
            const toolName: string = input.tool_name;
            if (AUTO_APPROVED.has(toolName)) {
              return {
                hookSpecificOutput: {
                  hookEventName: "PreToolUse" as const,
                  permissionDecision: "allow" as const,
                },
              };
            }

            const result = await onToolApproval(
              toolName,
              input.tool_input || {}
            );
            return {
              hookSpecificOutput: {
                hookEventName: "PreToolUse" as const,
                permissionDecision:
                  result.behavior === "allow"
                    ? ("allow" as const)
                    : ("deny" as const),
                permissionDecisionReason:
                  result.behavior === "deny" ? result.message : undefined,
              },
            };
          },
        ],
      },
    ];
  }

  return hooks;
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
    hooks: buildHooks(options.onToolApproval),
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
