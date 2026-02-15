import { describe, test, expect } from "bun:test";
import {
  buildSystemPrompt,
  processMessages,
  type ToolEvent,
} from "../src/conversation.js";

describe("buildSystemPrompt", () => {
  test("includes skill content in output", () => {
    const result = buildSystemPrompt("# My Skill\n\nLearn stuff");
    expect(result).toContain("# My Skill");
    expect(result).toContain("Learn stuff");
  });

  test("includes tutor role instructions", () => {
    const result = buildSystemPrompt("# Skill");
    expect(result).toContain("interactive learning tutor");
  });

  test("includes annotation instructions", () => {
    const result = buildSystemPrompt("# Skill");
    expect(result).toContain("do NOT repeat the raw output");
    expect(result).toContain("annotate key lines");
  });

  test("includes free-form chat instructions", () => {
    const result = buildSystemPrompt("# Skill");
    expect(result).toContain("patient teacher");
  });
});

describe("processMessages", () => {
  test("streams text from partial messages (stream_event)", async () => {
    async function* mockMessages() {
      yield {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "Hello" },
        },
      };
      yield {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "text_delta", text: ", learner!" },
        },
      };
      // Complete assistant message follows — should be skipped
      yield {
        type: "assistant",
        message: { content: [{ type: "text", text: "Hello, learner!" }] },
      };
    }

    const streamed: string[] = [];
    await processMessages(mockMessages(), (text) => streamed.push(text));
    expect(streamed).toEqual(["Hello", ", learner!"]);
  });

  test("falls back to assistant messages when no partial messages", async () => {
    async function* mockMessages() {
      yield {
        type: "assistant",
        message: { content: [{ type: "text", text: "Welcome!" }] },
      };
    }

    const streamed: string[] = [];
    await processMessages(mockMessages(), (text) => streamed.push(text));
    expect(streamed).toEqual(["Welcome!"]);
  });

  test("detects tool_use blocks in non-streaming assistant messages", async () => {
    async function* mockMessages() {
      yield {
        type: "assistant",
        message: {
          content: [
            { type: "tool_use", name: "Bash", input: { command: "echo hi" } },
            { type: "text", text: "Done." },
          ],
        },
      };
    }

    const streamed: string[] = [];
    const toolEvents: ToolEvent[] = [];
    await processMessages(
      mockMessages(),
      (text) => streamed.push(text),
      (event) => toolEvents.push(event)
    );
    expect(streamed).toEqual(["Done."]);
    expect(toolEvents).toEqual([
      { type: "tool_use", toolName: "Bash", input: { command: "echo hi" } },
    ]);
  });

  test("ignores non-text-delta stream events", async () => {
    async function* mockMessages() {
      yield {
        type: "stream_event",
        event: { type: "message_start" },
      };
      yield {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "Hi" },
        },
      };
      yield {
        type: "stream_event",
        event: { type: "message_stop" },
      };
    }

    const streamed: string[] = [];
    await processMessages(mockMessages(), (text) => streamed.push(text));
    expect(streamed).toEqual(["Hi"]);
  });

  test("surfaces errors from result messages", async () => {
    async function* mockMessages() {
      yield {
        type: "result",
        subtype: "error_during_execution",
        errors: ["Something went wrong"],
      };
    }

    const streamed: string[] = [];
    await processMessages(mockMessages(), (text) => streamed.push(text));
    expect(streamed[0]).toContain("Error");
    expect(streamed[0]).toContain("Something went wrong");
  });

  test("detects tool_use from stream events", async () => {
    async function* mockMessages() {
      yield {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "Let me run that." },
        },
      };
      yield {
        type: "stream_event",
        event: {
          type: "content_block_start",
          content_block: { type: "tool_use", name: "Bash" },
        },
      };
      yield {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: '{"command":' },
        },
      };
      yield {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: '"ls -la"}' },
        },
      };
      yield {
        type: "stream_event",
        event: { type: "content_block_stop" },
      };
    }

    const streamed: string[] = [];
    const toolEvents: ToolEvent[] = [];
    await processMessages(
      mockMessages(),
      (text) => streamed.push(text),
      (event) => toolEvents.push(event)
    );
    expect(streamed).toEqual(["Let me run that."]);
    expect(toolEvents).toEqual([
      { type: "tool_use", toolName: "Bash", input: { command: "ls -la" } },
    ]);
  });

  test("captures session ID from system init message", async () => {
    async function* mockMessages() {
      yield {
        type: "system",
        subtype: "init",
        session_id: "test-session-123",
      };
      yield {
        type: "assistant",
        message: { content: [{ type: "text", text: "Hi" }] },
      };
    }

    const streamed: string[] = [];
    const sessionId = await processMessages(mockMessages(), (text) =>
      streamed.push(text)
    );
    expect(sessionId).toBe("test-session-123");
    expect(streamed).toEqual(["Hi"]);
  });
});
