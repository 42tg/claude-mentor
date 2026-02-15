import { describe, test, expect } from "bun:test";
import { parseInput } from "../src/input-parser.js";

describe("parseInput", () => {
  test("! prefix returns command type with stripped prefix", () => {
    const result = parseInput("!jj log");
    expect(result.type).toBe("command");
    expect(result.content).toBe("jj log");
  });

  test("no prefix returns chat type", () => {
    const result = parseInput("How does rebasing work?");
    expect(result.type).toBe("chat");
    expect(result.content).toBe("How does rebasing work?");
  });

  test("quit returns exit type", () => {
    expect(parseInput("quit")).toEqual({ type: "exit", content: "" });
  });

  test("exit returns exit type", () => {
    expect(parseInput("exit")).toEqual({ type: "exit", content: "" });
  });

  test("trims whitespace", () => {
    const result = parseInput("  !  jj status  ");
    expect(result.type).toBe("command");
    expect(result.content).toBe("jj status");
  });

  test("empty ! treated as chat", () => {
    const result = parseInput("!");
    expect(result.type).toBe("chat");
    expect(result.content).toBe("!");
  });

  test("multi-word commands preserved", () => {
    const result = parseInput("!docker run -it --rm ubuntu:latest bash");
    expect(result.type).toBe("command");
    expect(result.content).toBe("docker run -it --rm ubuntu:latest bash");
  });

  test("empty input returns chat with empty content", () => {
    const result = parseInput("");
    expect(result.type).toBe("chat");
    expect(result.content).toBe("");
  });
});
