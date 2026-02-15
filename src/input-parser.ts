export type InputType = "command" | "chat" | "exit";

export interface ParsedInput {
  type: InputType;
  content: string;
}

export function parseInput(raw: string): ParsedInput {
  const trimmed = raw.trim();

  if (trimmed === "quit" || trimmed === "exit") {
    return { type: "exit", content: "" };
  }

  if (trimmed.startsWith("!") && trimmed.length > 1) {
    return { type: "command", content: trimmed.slice(1).trim() };
  }

  return { type: "chat", content: trimmed };
}
