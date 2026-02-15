import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { resolveSkill } from "../src/skill-resolver.js";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

describe("resolveSkill", () => {
  let tmpDir: string;
  let fakeCwd: string;
  let fakeHome: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "skill-test-"));
    fakeCwd = join(tmpDir, "cwd");
    fakeHome = join(tmpDir, "home");
    mkdirSync(fakeCwd, { recursive: true });
    mkdirSync(fakeHome, { recursive: true });
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  test("finds skill in cwd .claude/skills/", () => {
    const skillDir = join(fakeCwd, ".claude", "skills", "my-skill");
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(join(skillDir, "SKILL.md"), "# My Skill");

    const result = resolveSkill("my-skill", fakeCwd, fakeHome);
    expect(result).toBe(join(skillDir, "SKILL.md"));
  });

  test("falls back to home .claude/skills/", () => {
    const skillDir = join(fakeHome, ".claude", "skills", "my-skill");
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(join(skillDir, "SKILL.md"), "# My Skill");

    const result = resolveSkill("my-skill", fakeCwd, fakeHome);
    expect(result).toBe(join(skillDir, "SKILL.md"));
  });

  test("cwd takes priority over home", () => {
    const cwdSkillDir = join(fakeCwd, ".claude", "skills", "my-skill");
    mkdirSync(cwdSkillDir, { recursive: true });
    writeFileSync(join(cwdSkillDir, "SKILL.md"), "# CWD Skill");

    const homeSkillDir = join(fakeHome, ".claude", "skills", "my-skill");
    mkdirSync(homeSkillDir, { recursive: true });
    writeFileSync(join(homeSkillDir, "SKILL.md"), "# Home Skill");

    const result = resolveSkill("my-skill", fakeCwd, fakeHome);
    expect(result).toBe(join(cwdSkillDir, "SKILL.md"));
  });

  test("accepts direct file path", () => {
    const filePath = join(tmpDir, "direct-skill.md");
    writeFileSync(filePath, "# Direct");

    const result = resolveSkill(filePath, fakeCwd, fakeHome);
    expect(result).toBe(filePath);
  });

  test("throws descriptive error when skill not found", () => {
    expect(() => resolveSkill("nonexistent", fakeCwd, fakeHome)).toThrow(
      'Skill "nonexistent" not found'
    );
  });
});
