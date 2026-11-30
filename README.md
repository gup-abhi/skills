# skills

Standalone [Claude Code](https://claude.com/claude-code) skills. Each skill works in any repo and depends on nothing outside its own folder.

## Skills

| Skill | What it does |
|---|---|
| [code-review-everything](skills/code-review-everything/SKILL.md) | Reviews a diff or PR through every lens the change needs (spec, standards, breaker, cross-file, tests, design, simplicity, performance, privacy and security, UI, native), one subagent per lens picked from the diff, then verifies each finding and returns one list. |

## Install

As a plugin (all skills, updates through `/plugin`), inside Claude Code:

```
/plugin install gup-abhi-skills --marketplace gup-abhi/skills
```

Where `/plugin` isn't available (for example the VS Code extension), use the CLI from any terminal:

```bash
claude plugin marketplace add gup-abhi/skills
claude plugin install gup-abhi-skills@gup-abhi
```

Skills then run as `/gup-abhi-skills:<skill-name>`, for example `/gup-abhi-skills:code-review-everything`.

Or by hand: clone once, then link the skills you want into your personal skills folder:

```bash
git clone https://github.com/gup-abhi/skills.git ~/skills
ln -s ~/skills/skills/code-review-everything ~/.claude/skills/code-review-everything
```

To use a skill in one project only, link it into that project's `.claude/skills/` instead. Run `git pull` in `~/skills` to update.

## Adding a skill

1. Create `skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter. Extra files the skill needs go in the same folder.
2. Keep it standalone: no references to other skills, project-specific agents, files or branches.
3. Add a row to the table above.
4. Bump `version` in `.claude-plugin/plugin.json` so plugin users get the update.

## License

[MIT](LICENSE)
