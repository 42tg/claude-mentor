import { existsSync } from "fs";
import { resolve } from "path";
import { homedir } from "os";

export function resolveSkill(
  name: string,
  cwd: string = process.cwd(),
  home: string = homedir()
): string {
  const candidates = [
    resolve(cwd, ".claude", "skills", name, "SKILL.md"),
    resolve(home, ".claude", "skills", name, "SKILL.md"),
    resolve(name),
  ];

  for (const path of candidates) {
    if (existsSync(path)) {
      return path;
    }
  }

  throw new Error(
    `Skill "${name}" not found. Searched:\n` +
      candidates.map((p) => `  - ${p}`).join("\n")
  );
}
