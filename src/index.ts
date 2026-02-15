#!/usr/bin/env bun
import { readFileSync } from "fs";
import { resolveSkill } from "./skill-resolver.js";
import { parseInput } from "./input-parser.js";
import { executeCommand, stripAnsi } from "./tools.js";
import { buildInjection } from "./injection.js";
import { buildSystemPrompt, runTurn } from "./conversation.js";
import { createTerminal, colors } from "./terminal.js";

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
  const sessionOpts = { systemPrompt, cwd };

  console.log(colors.bold("\nStarting interactive learning session...\n"));
  console.log(colors.dim("Type messages to chat with your tutor."));
  console.log(colors.dim("Use !command to run shell commands directly."));
  console.log(colors.dim('Type "quit" or "exit" to end the session.\n'));

  // Initial turn: Claude welcomes the user — captures session ID
  let sessionId = await runTurn(
    "I'm ready to start learning. Please introduce the available scenarios and ask which one I'd like to try.",
    sessionOpts,
    (text) => terminal.write(text)
  );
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
      message = `I ran \`${parsed.content}\`:\n\`\`\`\n${cleanOutput}\n\`\`\`\n\n${injection}`;
    } else {
      message = parsed.content;
    }

    const newId = await runTurn(
      message,
      { ...sessionOpts, resume: sessionId },
      (text) => terminal.write(text)
    );
    if (newId) sessionId = newId;
    terminal.writeLine("");
  }

  terminal.close();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
