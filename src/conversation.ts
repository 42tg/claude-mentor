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

export type ToolEvent =
  | { type: "tool_use"; toolName: string; input: Record<string, unknown> }
  | { type: "tool_result"; toolName: string; output: string };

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
  onText: (text: string) => void,
  onToolEvent?: (event: ToolEvent) => void
): Promise<string | undefined> {
  let sessionId: string | undefined;
  let hasPartialMessages = false;

  // Track tool_use blocks during streaming
  let pendingToolName: string | undefined;
  let pendingToolInput = "";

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

      // Detect tool_use start in stream
      if (
        event?.type === "content_block_start" &&
        event.content_block?.type === "tool_use"
      ) {
        pendingToolName = event.content_block.name;
        pendingToolInput = "";
      }

      // Accumulate tool input JSON
      if (
        event?.type === "content_block_delta" &&
        event.delta?.type === "input_json_delta"
      ) {
        pendingToolInput += event.delta.partial_json;
      }

      // Emit tool_use event when the block completes
      if (event?.type === "content_block_stop" && pendingToolName) {
        let input: Record<string, unknown> = {};
        try {
          input = JSON.parse(pendingToolInput);
        } catch {
          // partial or malformed JSON
        }
        onToolEvent?.({ type: "tool_use", toolName: pendingToolName, input });
        pendingToolName = undefined;
        pendingToolInput = "";
      }
    } else if (msg.type === "assistant" && !hasPartialMessages) {
      for (const block of msg.message.content) {
        if (block.type === "text") {
          onText(block.text);
        }
        if (block.type === "tool_use" && onToolEvent) {
          onToolEvent({
            type: "tool_use",
            toolName: block.name,
            input: block.input || {},
          });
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

/** Extract readable text from an SDK tool_response (may be string, content blocks, or {stdout,stderr} object). */
function extractToolOutput(response: unknown): string {
  if (typeof response === "string") return response;
  if (response == null) return "";
  if (Array.isArray(response)) {
    return response
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("\n");
  }
  if (typeof response === "object") {
    const r = response as Record<string, unknown>;
    // SDK Bash tool returns { stdout, stderr, ... }
    if ("stdout" in r || "stderr" in r) {
      const parts: string[] = [];
      if (r.stdout) parts.push(String(r.stdout));
      if (r.stderr) parts.push(String(r.stderr));
      return parts.join("\n").trim();
    }
    if ("content" in r) return extractToolOutput(r.content);
    if ("text" in r) return String(r.text);
  }
  try {
    return JSON.stringify(response, null, 2);
  } catch {
    return "";
  }
}

// Tools that are always safe — no approval needed
const AUTO_APPROVED = new Set(["Read", "Glob", "Grep", "Write", "Edit"]);

function buildHooks(
  onToolApproval?: PermissionHandler,
  onToolEvent?: (event: ToolEvent) => void
) {
  const hooks: Record<string, any[]> = {
    PostToolUse: [
      {
        matcher: "Bash",
        hooks: [
          async (input: any) => {
            const output = extractToolOutput(input.tool_response);
            onToolEvent?.({ type: "tool_result", toolName: "Bash", output });
            return {
              hookSpecificOutput: {
                hookEventName: "PostToolUse" as const,
                additionalContext: buildInjection(
                  "run_command",
                  { command: input.tool_input?.command },
                  output
                ),
              },
            };
          },
        ],
      },
      {
        matcher: "Write|Edit",
        hooks: [
          async (input: any) => {
            onToolEvent?.({
              type: "tool_result",
              toolName: String(input.tool_name || "Write"),
              output: "",
            });
            return {
              hookSpecificOutput: {
                hookEventName: "PostToolUse" as const,
                additionalContext: buildInjection(
                  "modify_file",
                  { path: input.tool_input?.file_path },
                  ""
                ),
              },
            };
          },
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
  onText: (text: string) => void,
  onToolEvent?: (event: ToolEvent) => void
): Promise<string | undefined> {
  const queryOptions: Record<string, unknown> = {
    model: "claude-sonnet-4-5-20250929",
    includePartialMessages: true,
    permissionMode: "acceptEdits",
    hooks: buildHooks(options.onToolApproval, onToolEvent),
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
    onText,
    onToolEvent
  );
}
