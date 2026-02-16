# claude-mentor

Turn a dedicated skill file into a hands-on, interactive learning session in your terminal.

An AI tutor guides you step by step through real commands on your real machine — explaining output, answering questions, and editing files for you. You drive; the tutor teaches.

## Prerequisites

- [Bun](https://bun.sh) runtime
- [pnpm](https://pnpm.io) package manager
- An [Anthropic API key](https://console.anthropic.com/) set as `ANTHROPIC_API_KEY`

## Install

```bash
git clone <repo-url>
cd claude-mentor
pnpm install
```

### Global install via `bun link`

To use `claude-mentor` as a command from any directory:

```bash
cd claude-mentor
bun link
```

This registers the `claude-mentor` binary globally. You can now run it from anywhere:

```bash
claude-mentor <skill-name>
```

To unlink later: `bun unlink claude-mentor`

## Quickstart

Set up a throwaway project and start the bundled jj tutorial in under a minute:

```bash
# Create a temporary practice repo
mkdir /tmp/mentor-demo && cd /tmp/mentor-demo
git init && echo "# Demo" > README.md && git add . && git commit -m "init"

# Copy the skill into the project (or use ~/.claude/skills/ for global access)
mkdir -p .claude/skills
cp -r /path/to/claude-mentor/.claude/skills/jj-interactive-learning .claude/skills/

# Start the session
claude-mentor jj-interactive-learning
```

If you haven't run `bun link`, use `bun src/index.ts` instead of `claude-mentor`.

## Usage

```bash
claude-mentor <skill-name>
```

The skill name is resolved in order:

1. `./.claude/skills/<name>/SKILL.md` (project-local)
2. `~/.claude/skills/<name>/SKILL.md` (global)
3. Direct file path

### Inside a session

| Input | What happens |
|---|---|
| Type a message | Chat with the tutor — ask questions, get explanations |
| `!command` | Run a shell command and have the tutor explain the output |
| `quit` or `exit` | End the session |

The tutor can also run commands and edit files on your behalf. You'll be prompted to approve any shell commands before they execute.

## Writing your own skill

A skill is a single `SKILL.md` file placed in `.claude/skills/<skill-name>/SKILL.md` (either in your project or in `~/.claude/skills/` for global access).

The file should contain:

- **Overview** — what the skill teaches
- **Concepts** — key ideas the learner should understand
- **Scenarios** — step-by-step guided walkthroughs, each with:
  - A clear instruction for the learner
  - The command to run (or an action the tutor should take, like editing a file)
  - Teaching points to explain after each step
- **Scenario selection** — a menu presented at the start of the session

See [`.claude/skills/jj-interactive-learning/SKILL.md`](.claude/skills/jj-interactive-learning/SKILL.md) for a complete example.

### Tips for writing skills

- Write step instructions as if speaking to the learner directly
- For steps where the tutor should edit files, write: `Action: USE THE WRITE OR EDIT TOOL to <description>. Do NOT ask the user to do this manually.`
- Include teaching points after each step — the tutor uses these to explain what happened
- Add a troubleshooting section for common errors
- The CLI is skill-agnostic: any topic that involves running terminal commands works

## License

[MIT](LICENSE)
