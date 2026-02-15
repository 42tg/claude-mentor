#!/usr/bin/env bun
import { readFileSync } from "fs";
import { resolveSkill } from "./skill-resolver.js";
import { parseInput } from "./input-parser.js";
import { executeCommand, stripAnsi } from "./tools.js";
import { buildInjection } from "./injection.js";
import { buildSystemPrompt, runTurn, type ToolEvent } from "./conversation.js";
import { createTerminal, colors, createAnsiResolver } from "./terminal.js";

const FORMAT_REMINDER =
  "\n\n[FORMAT REMINDER: Use \\x1b ANSI escape codes for ALL formatting. " +
  "NEVER use markdown — no ``` fences, no # headers, no **bold**, no `backticks`. " +
  "Use \\x1b[1;36m for headers, \\x1b[1;32m for commands, \\x1b[35m for annotations.]";

async function main() {
  const skillName = process.argv[2];

  if (!skillName) {
    console.error("Usage: claude-mentor <skill-name>");
    console.error("Example: claude-mentor jj-interactive-learning");
    process.exit(1);
  }

  let skillPath: string;
  try {
    skillPath = resolveSkill(skillName);
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }

  const skillContent = readFileSync(skillPath, "utf-8");
  const systemPrompt = buildSystemPrompt(skillContent);
  const cwd = process.cwd();
  const terminal = createTerminal();

  const onToolApproval = async (
    toolName: string,
    input: Record<string, unknown>
  ) => {
    let description: string;
    if (toolName === "Bash") {
      description = `Run command: ${colors.cyan(String(input.command || ""))}`;
    } else {
      description = `Use tool ${colors.cyan(toolName)}`;
    }

    terminal.writeLine("");
    terminal.writeLine(
      `${colors.yellow("⚡ Permission requested:")} ${description}`
    );
    const allowed = await terminal.confirm(
      `${colors.dim("  Allow? [y/N] ")}`
    );

    if (allowed) {
      return { behavior: "allow" as const };
    }
    return { behavior: "deny" as const, message: "User denied permission" };
  };

  const onToolEvent = (event: ToolEvent) => {
    if (event.type === "tool_use") {
      let detail: string;
      switch (event.toolName) {
        case "Bash":
          detail = String(event.input.command || "");
          break;
        case "Write":
        case "Edit":
        case "Read":
          detail = String(event.input.file_path || "");
          break;
        case "Glob":
          detail = String(event.input.pattern || "");
          break;
        case "Grep":
          detail = String(event.input.pattern || "");
          break;
        default:
          detail = "";
      }
      terminal.writeLine(
        `\n${colors.dim("⚙")} ${colors.dim(event.toolName + ":")} ${colors.cyan(detail)}`
      );
    } else if (event.type === "tool_result" && event.output) {
      const lines = event.output.split("\n").filter((l) => l.trim());
      if (lines.length > 0) {
        const preview = lines.slice(0, 5).join("\n");
        const more =
          lines.length > 5
            ? `\n${colors.dim(`  ... (${lines.length - 5} more lines)`)}`
            : "";
        terminal.writeLine(colors.dim(preview) + more);
      }
    }
  };

  const sessionOpts = { systemPrompt, cwd, onToolApproval };

  console.log(colors.bold("\nStarting interactive learning session...\n"));
  console.log(colors.dim("Type messages to chat with your tutor."));
  console.log(colors.dim("Use !command to run shell commands directly."));
  console.log(colors.dim('Type "quit" or "exit" to end the session.\n'));

  // Initial turn: Claude welcomes the user — captures session ID
  const ansi = createAnsiResolver();
  let sessionId = await runTurn(
    "I'm ready to start learning. Please introduce the available scenarios and ask which one I'd like to try.",
    sessionOpts,
    (text) => terminal.write(ansi.push(text)),
    onToolEvent
  );
  terminal.write(ansi.flush());
  terminal.writeLine("");

  // Main loop
  while (true) {
    const raw = await terminal.prompt();
    const parsed = parseInput(raw);

    if (parsed.type === "exit") {
      terminal.writeLine(colors.yellow("\nGoodbye! Happy learning!\n"));
      break;
    }

    let message: string;
    if (parsed.type === "command") {
      const result = executeCommand(parsed.content, cwd);
      terminal.writeLine(`\n${result.output}\n`); // raw output with ANSI colors

      const cleanOutput = stripAnsi(result.output); // plain text for Claude
      const injection = buildInjection(
        "run_command",
        { command: parsed.content },
        cleanOutput
      );
      message = `I ran \`${parsed.content}\`:\n\`\`\`\n${cleanOutput}\n\`\`\`\n\n${injection}${FORMAT_REMINDER}`;
    } else {
      message = parsed.content + FORMAT_REMINDER;
    }

    const turnAnsi = createAnsiResolver();
    const newId = await runTurn(
      message,
      { ...sessionOpts, resume: sessionId },
      (text) => terminal.write(turnAnsi.push(text)),
      onToolEvent
    );
    terminal.write(turnAnsi.flush());
    if (newId) sessionId = newId;
    terminal.writeLine("");
  }

  terminal.close();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
