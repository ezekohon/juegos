# MCP de la colección

Este repo incluye un servidor MCP local por stdio. Se inicia con `npm run mcp` y publica herramientas de consulta para agentes. No escribe en la planilla ni modifica datos.

También expone MCP por Streamable HTTP en `/api/mcp`, para clientes remotos. En producción, la URL es `https://juegos-woad.vercel.app/api/mcp` una vez desplegado este cambio. El endpoint es público y de solo lectura, igual que el catálogo publicado en la web.

## Herramientas

- `find_games`: busca por nombre, dueño, categoría, jugadores, “Best for”, cooperativo, mecánica, duración y complejidad. Incluye `limit` y `offset`.
- `get_game_details`: obtiene un juego por nombre y ofrece sugerencias si no hay coincidencia exacta.
- `recommend_games`: recomienda opciones para una cantidad de jugadores con filtros opcionales de duración, complejidad, modo, dueño y categoría.
- `get_collection_overview`: devuelve totales por dueño y categoría, y cobertura de datos BGG.

## Fuentes y actualización

La colección se lee desde la planilla pública en Google Sheets y se vuelve a consultar cada cinco minutos. El archivo versionado `bgg-data.json` aporta rating, complejidad, duración, año y mecánicas cuando está disponible. Los filtros que dependen de duración o complejidad excluyen los juegos sin esos datos para no presentarlos como coincidencias seguras. Las credenciales de BGG no son necesarias para estas herramientas.

Para apuntar a otra planilla publicada, configura `GAMES_CSV_URL` en el entorno del proceso MCP. No pongas tokens ni claves en `.mcp.json` o `.codex/config.toml`.

## Clientes

- Codex: `.codex/config.toml` registra el servidor para este proyecto. Codex solo carga la configuración del repo cuando el proyecto es de confianza.
- Claude Code: `.mcp.json` registra el mismo comando a nivel del proyecto.
- Otros clientes MCP: configura un servidor stdio con comando `npm`, argumentos `run mcp` y el directorio raíz del repo como `cwd`.
- Clientes con transporte HTTP: configura `https://juegos-woad.vercel.app/api/mcp` como URL del servidor después del despliegue.

Instala dependencias con `npm install` antes de iniciar el servidor.
