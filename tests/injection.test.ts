import { describe, test, expect } from "bun:test";
import { buildInjection } from "../src/injection.js";

describe("buildInjection", () => {
  test("run_command injection starts with TUTOR GUIDANCE marker", () => {
    const result = buildInjection(
      "run_command",
      { command: "jj log" },
      "@ qpvuntsm root"
    );
    expect(result).toStartWith("[TUTOR GUIDANCE");
  });

  test("run_command injection includes show complete raw output directive", () => {
    const result = buildInjection(
      "run_command",
      { command: "jj log" },
      "some output"
    );
    expect(result).toContain("COMPLETE raw output");
  });

  test("run_command injection includes annotate key lines directive", () => {
    const result = buildInjection(
      "run_command",
      { command: "jj status" },
      "Working copy"
    );
    expect(result).toContain("Annotate key lines");
  });

  test("run_command injection includes present next step directive", () => {
    const result = buildInjection(
      "run_command",
      { command: "jj init" },
      "Initialized"
    );
    expect(result).toContain("present the next step");
  });

  test("run_command injection includes the command name", () => {
    const result = buildInjection(
      "run_command",
      { command: "docker ps" },
      "CONTAINER ID"
    );
    expect(result).toContain("docker ps");
  });

  test("modify_file injection includes explain the change directive", () => {
    const result = buildInjection(
      "modify_file",
      { path: "README.md", content: "new content" },
      "File written"
    );
    expect(result).toContain("Explain what was changed");
  });

  test("modify_file injection includes the file path", () => {
    const result = buildInjection(
      "modify_file",
      { path: "src/main.js" },
      "File written"
    );
    expect(result).toContain("src/main.js");
  });

  test("read_file returns minimal injection", () => {
    const result = buildInjection(
      "read_file",
      { path: "test.txt" },
      "contents"
    );
    expect(result).toStartWith("[TUTOR GUIDANCE");
    expect(result.length).toBeLessThan(200);
  });

  test("unknown tool returns generic guidance", () => {
    const result = buildInjection("unknown_tool", {}, "output");
    expect(result).toStartWith("[TUTOR GUIDANCE");
    expect(result).toContain("unknown_tool");
  });
});
