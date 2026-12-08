# Skills de Claude

Skills propias para Claude (claude.ai, la app de escritorio y Claude Code). Cada carpeta es una skill: un `SKILL.md` con las instrucciones y, si hace falta, `scripts/` con código que la skill ejecuta y `assets/` con plantillas.

## Skills

| Skill | Qué hace |
|---|---|
| [camino-santiago-perfil](camino-santiago-perfil/) | Crea una página interactiva con el perfil de altitud continuo de cualquier tramo de un Camino de Santiago (etapas, poblaciones, distancias, subida y bajada, zoom por etapa) a partir de Gronze.com. |

## Instalar una skill

- **Claude (web y escritorio):** empaquétala (abajo) y sube el archivo `.skill` donde gestionas tus skills en Claude.
- **Claude Code:** copia la carpeta de la skill a `~/.claude/skills/` (para todos tus proyectos) o a `.claude/skills/` dentro de un proyecto.

## Empaquetar

```bash
./empaquetar.sh camino-santiago-perfil
```

Crea `dist/camino-santiago-perfil.skill`, un zip con la carpeta de la skill. La carpeta `dist/` no se sube al repositorio.

## Añadir una skill nueva

1. Crea una carpeta con el nombre de la skill (en minúsculas y con guiones) y dentro un `SKILL.md` con `name` y `description` en la cabecera.
2. Añádela a la tabla de arriba.
3. Empaquétala para instalarla en Claude.

## Notas sobre camino-santiago-perfil

- Necesita un navegador que Claude pueda manejar (el navegador integrado de la app o Claude in Chrome), porque Gronze no responde a peticiones hechas fuera de un navegador, y `python3` para construir la página.
- Los datos son de [Gronze.com](https://www.gronze.com): la skill lee sus páginas al usarla, de una en una, y la página generada cita la fuente. El repositorio no contiene contenido de Gronze.
- Las altitudes se leen de los gráficos de desnivel de Gronze, así que son aproximadas (±10 m).

## Licencia

[MIT](LICENSE): puedes usar, copiar, modificar y compartir estas skills, también en proyectos comerciales, siempre que mantengas el aviso de copyright y la licencia. Los datos que las skills leen de otros sitios (como Gronze.com) no están cubiertos por esta licencia y siguen siendo de sus autores.
