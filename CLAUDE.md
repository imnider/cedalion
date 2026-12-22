# cedalion

Mod de Claude Code que cambia solo lo que se ve en la terminal. El repositorio es público.

## Antes de dar un cambio por bueno
1. `claude plugin test .` y `claude plugin validate .` sin errores.
2. Revisión de tipos con `npx -p typescript tsc -p .` (los tipos aparecen tras abrir `claude --plugin-dir .` una vez).
3. Una captura real con `tools/capture.py`: las pruebas no detectan fallos visuales.

## Reglas
- Todo texto visible va en `hooks/texts.ts`, en inglés y en español.
- El inglés es el idioma por defecto. `README.md` y `README.es.md` dicen lo mismo: se cambian juntos.
- Los comentarios del código y `docs/development.md` van en español.
- Cada versión sube `version` en `.claude-plugin/plugin.json` y se anota en `CHANGELOG.md`.
- Nada de datos personales ni de empresas: ni rutas, ni ramas, ni correos, ni cifras de uso. Las capturas públicas se hacen con `EJEMPLO=1` y una carpeta de ejemplo.
- «Claude» y «OpenCode» son marcas de otros: no van en el nombre, el tema ni los comandos.
- El mod no escribe en los ajustes de la persona. Si Claude Code rechaza algo, se busca otra vía oficial; solo `install.ps1`, que ejecuta la persona, toca `settings.json`.

## Antes de insistir
`docs/development.md` tiene los límites de Claude Code ya comprobados. No repetir esos intentos salvo con una versión nueva.
