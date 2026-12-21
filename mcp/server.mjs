import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as z from 'zod/v4';
import { formatGame, gameMatches, getGames, normalizeGameName } from './catalog.mjs';

function jsonResult(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

function jsonError(error) {
  return { content: [{ type: 'text', text: error.message || String(error) }], isError: true };
}

const commonFilters = {
  query: z.string().trim().min(1).optional().describe('Texto parcial del nombre del juego.'),
  owner: z.string().trim().min(1).optional().describe('Dueño del juego, por ejemplo Eze o Eli.'),
  category: z.string().trim().min(1).optional().describe('Coincidencia parcial de categoría.'),
  players: z.number().int().min(1).max(20).optional().describe('Cantidad exacta de personas que van a jugar; usa el rango de jugadores admitido.'),
  bestForPlayers: z.number().int().min(1).max(20).optional().describe('Cantidad para la que BGG/planilla indica que el juego funciona mejor.'),
  cooperative: z.boolean().optional().describe('Filtrar cooperativos (true) o competitivos (false).'),
  mechanic: z.string().trim().min(1).optional().describe('Coincidencia parcial de una mecánica BGG.'),
  minMinutes: z.number().int().positive().max(600).optional().describe('Duración mínima en minutos según BGG; excluye juegos sin este dato.'),
  maxMinutes: z.number().int().positive().max(600).optional().describe('Duración máxima en minutos según BGG; excluye juegos sin este dato.'),
  maxComplexity: z.number().min(1).max(5).optional().describe('Peso máximo de complejidad BGG, entre 1 y 5; excluye juegos sin este dato.'),
};

export function createMcpServer() {
  const server = new McpServer(
    { name: 'juegos-eze-eli', version: '1.0.0' },
    {
      instructions: 'Consulta de solo lectura de la colección Juegos Eze & Eli. Usa players para las personas que jugarán y bestForPlayers para la cantidad recomendada. Los filtros BGG de duración/complejidad excluyen juegos sin esos datos. La planilla pública se actualiza cada cinco minutos.',
    },
  );

  server.registerTool(
    'find_games',
    {
      description: 'Busca juegos de la colección y filtra por nombre, dueño, categoría, cantidad de jugadores, duración, complejidad, mecánica o modo cooperativo. Lee la planilla publicada y complementa con el snapshot local de BoardGameGeek.',
      inputSchema: z.object({
        ...commonFilters,
        limit: z.number().int().min(1).max(50).default(20).describe('Máximo de resultados.'),
        offset: z.number().int().min(0).default(0).describe('Cantidad de resultados a saltar para paginar.'),
      }),
    },
    async filters => {
      try {
        const games = await getGames();
        const matches = games.filter(game => gameMatches(game, filters));
        const results = matches.slice(filters.offset, filters.offset + filters.limit);
        return jsonResult({
          total: matches.length,
          offset: filters.offset,
          nextOffset: filters.offset + results.length < matches.length ? filters.offset + results.length : null,
          games: results.map(formatGame),
        });
      } catch (error) {
        return jsonError(error);
      }
    },
  );

  server.registerTool(
    'get_game_details',
    {
      description: 'Consulta los datos de un juego por nombre. Si no hay coincidencia exacta, devuelve hasta cinco nombres similares para elegir.',
      inputSchema: z.object({ name: z.string().trim().min(1).describe('Nombre completo o parcial del juego.') }),
    },
    async ({ name }) => {
      try {
        const games = await getGames();
        const needle = normalizeGameName(name);
        const exact = games.find(game => normalizeGameName(game.name) === needle);
        if (exact) return jsonResult({ game: formatGame(exact) });

        const similar = games.filter(game => normalizeGameName(game.name).includes(needle)).slice(0, 5);
        return jsonResult({
          found: false,
          message: similar.length ? 'No hay coincidencia exacta; estos nombres podrían corresponder.' : 'No se encontró ese juego en la colección.',
          suggestions: similar.map(game => game.name),
        });
      } catch (error) {
        return jsonError(error);
      }
    },
  );

  server.registerTool(
    'recommend_games',
    {
      description: 'Encuentra opciones de la colección para una mesa. Requiere la cantidad real de jugadores y puede filtrar por mejor número de jugadores, tiempo, complejidad y modo cooperativo. Ordena primero juegos cuyo “Best for” incluye la cantidad solicitada, luego por rating BGG.',
      inputSchema: z.object({
        players: commonFilters.players.unwrap().describe('Cantidad de personas que van a jugar.'),
        bestForPlayers: commonFilters.bestForPlayers,
        mechanic: commonFilters.mechanic,
        minMinutes: commonFilters.minMinutes,
        maxMinutes: commonFilters.maxMinutes,
        maxComplexity: commonFilters.maxComplexity,
        cooperative: commonFilters.cooperative,
        owner: commonFilters.owner,
        category: commonFilters.category,
        limit: z.number().int().min(1).max(20).default(8),
      }),
    },
    async preferences => {
      try {
        const games = await getGames();
        const matches = games.filter(game => gameMatches(game, preferences));
        matches.sort((a, b) => {
          const aBest = preferences.players >= a.bestFor.min && preferences.players <= a.bestFor.max ? 1 : 0;
          const bBest = preferences.players >= b.bestFor.min && preferences.players <= b.bestFor.max ? 1 : 0;
          return bBest - aBest || (b.bgg?.rating ?? 0) - (a.bgg?.rating ?? 0) || a.name.localeCompare(b.name, 'es');
        });

        return jsonResult({
          requested: preferences,
          total: matches.length,
          games: matches.slice(0, preferences.limit).map(formatGame),
          note: 'Los filtros por duración y complejidad excluyen juegos que no tienen esos datos en BGG.',
        });
      } catch (error) {
        return jsonError(error);
      }
    },
  );

  server.registerTool(
    'get_collection_overview',
    {
      description: 'Resume el tamaño de la colección, los juegos por dueño y categoría, y cuántos tienen información disponible en el snapshot local de BGG.',
      inputSchema: z.object({}),
    },
    async () => {
      try {
        const games = await getGames();
        const countBy = key => Object.fromEntries(
          [...games.reduce((counts, game) => {
            const value = game[key] || 'Sin dato';
            counts.set(value, (counts.get(value) ?? 0) + 1);
            return counts;
          }, new Map()).entries()].sort(([a], [b]) => a.localeCompare(b, 'es')),
        );

        return jsonResult({
          totalGames: games.length,
          owners: countBy('owner'),
          categories: countBy('category'),
          withBGGData: games.filter(game => game.bgg).length,
          source: 'Google Sheets publicado como CSV',
          cacheMinutes: 5,
        });
      } catch (error) {
        return jsonError(error);
      }
    },
  );

  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  void serveStdio(createMcpServer);
}
