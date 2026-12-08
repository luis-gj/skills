# Claude skills

My own skills for Claude (claude.ai, the desktop app and Claude Code). Each folder is one skill: a `SKILL.md` with the instructions and, where needed, `scripts/` with code the skill runs and `assets/` with templates.

## Skills

| Skill | What it does |
|---|---|
| [camino-santiago-perfil](camino-santiago-perfil/) | Builds an interactive page with the continuous elevation profile of any stretch of a Camino de Santiago (stages, towns, distances, ascent and descent, zoom per stage) from Gronze.com. |

## Installing a skill

- **Claude (web and desktop):** package it (see below) and upload the `.skill` file wherever you manage your skills in Claude.
- **Claude Code:** copy the skill's folder to `~/.claude/skills/` (for all your projects) or to `.claude/skills/` inside a project.

## Packaging

```bash
./package.sh camino-santiago-perfil
```

Creates `dist/camino-santiago-perfil.skill`, a zip of the skill's folder. The `dist/` folder is not committed to the repository.

## Adding a new skill

1. Create a folder named after the skill (lowercase, with hyphens) containing a `SKILL.md` with `name` and `description` in its header.
2. Add it to the table above.
3. Package it to install it in Claude.

## Notes on camino-santiago-perfil

- The skill's instructions and the pages it generates are in Spanish.
- It needs a browser that Claude can drive (the app's built-in browser or Claude in Chrome), because Gronze does not respond to requests made outside a browser, and `python3` to build the page.
- The data comes from [Gronze.com](https://www.gronze.com): the skill reads its pages when it runs, one at a time, and the generated page cites the source. The repository contains no Gronze content.
- Altitudes are read from Gronze's elevation charts, so they are approximate (±10 m).

## License

[MIT](LICENSE): you may use, copy, modify and share these skills, including in commercial projects, as long as you keep the copyright notice and the license. Data the skills read from other sites (such as Gronze.com) is not covered by this license and remains the property of its authors.
