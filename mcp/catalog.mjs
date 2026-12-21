import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DEFAULT_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTUKKHxfJeS8Ih9L05KXp3URPZVcMlRt6hgyAA2ko_sO_SDWJYHv-SKfe8yfR4n2-vanxR88mUDj0Sb/pub?output=csv';
const SNAPSHOT_PATH = fileURLToPath(new URL('../bgg-data.json', import.meta.url));
const CACHE_TTL_MS = 5 * 60 * 1000;

const BGG_ID_OVERRIDES = {
  Paris: '282954',
  'Red Cathedral': '227224',
  'Luna capital': '323613',
  Bandido: '191925',
  'Jungle speed': '8098',
  'Basta!': '',
};

let cache;
let cacheExpiresAt = 0;
let refreshInFlight;

function normalizeText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      fields.push(field.trim());
      field = '';
    } else {
      field += char;
    }
  }

  fields.push(field.trim());
  return fields;
}

function parsePlayerRange(raw) {
  if (!raw?.trim()) return { min: 1, max: 99 };
  const value = raw.trim().toLowerCase().replace(/\(.*?\)/g, '').trim();
  const numbers = value.match(/\d+/g)?.map(Number) ?? [];
  if (!numbers.length) return { min: 1, max: 99 };
  if (value.includes('+') || value.includes('o +')) return { min: numbers[0], max: 99 };
  if (numbers.length > 1) return { min: Math.min(numbers[0], numbers[1]), max: Math.max(numbers[0], numbers[1]) };
  return { min: numbers[0], max: numbers[0] };
}

function parseGames(csv) {
  const lines = csv.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').filter(line => line.trim());
  if (lines.length < 2) throw new Error('La planilla no contiene juegos.');

  const headers = parseCsvLine(lines[0]).map(normalizeText);
  const findColumn = (...names) => headers.findIndex(header => names.includes(header));
  const columns = {
    name: findColumn('juego'),
    owner: findColumn('dueno'),
    category: findColumn('categoria'),
    bestFor: findColumn('best for'),
    players: findColumn('cantidad de jugadores', 'cantidad jugadores'),
    bggId: findColumn('id bgg', 'bgg_id', 'bgg id'),
  };
  if (columns.name < 0) throw new Error('No se encontró la columna Juego en la planilla.');

  return lines.slice(1).flatMap(line => {
    const values = parseCsvLine(line);
    const get = (key, fallback = -1) => values[columns[key] >= 0 ? columns[key] : fallback]?.trim() ?? '';
    const name = get('name', 0);
    if (!name) return [];

    const bestForRaw = get('bestFor', 3);
    const playerCountRaw = get('players');
    const sheetBggId = get('bggId', 4).replace(/\D/g, '');
    const bggId = Object.hasOwn(BGG_ID_OVERRIDES, name) ? BGG_ID_OVERRIDES[name] : sheetBggId;
    const players = parsePlayerRange(playerCountRaw);
    const bestFor = parsePlayerRange(bestForRaw);

    return [{
      name,
      owner: get('owner', 1),
      category: get('category', 2),
      players,
      playerCountRaw,
      bestFor,
      bestForRaw,
      bggId,
    }];
  });
}

async function loadBGGSnapshot() {
  try {
    return JSON.parse(await readFile(SNAPSHOT_PATH, 'utf8'));
  } catch {
    return {};
  }
}

async function fetchGames() {
  const csvUrl = process.env.GAMES_CSV_URL || DEFAULT_CSV_URL;
  const response = await fetch(csvUrl, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`No se pudo leer la planilla: HTTP ${response.status}.`);
  const [games, bggSnapshot] = await Promise.all([response.text().then(parseGames), loadBGGSnapshot()]);
  return games.map(game => ({ ...game, bgg: game.bggId ? bggSnapshot[game.bggId] ?? null : null }));
}

export async function getGames({ forceRefresh = false } = {}) {
  if (!forceRefresh && cache && Date.now() < cacheExpiresAt) return cache;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = fetchGames()
    .then(games => {
      cache = games;
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      return games;
    })
    .finally(() => { refreshInFlight = undefined; });

  return refreshInFlight;
}

export function formatGame(game) {
  const data = {
    name: game.name,
    owner: game.owner || null,
    category: game.category || null,
    players: game.playerCountRaw || `${game.players.min}-${game.players.max}`,
    bestFor: game.bestForRaw || null,
    bggId: game.bggId || null,
  };

  if (game.bgg) {
    data.bgg = {
      rating: game.bgg.rating,
      complexity: game.bgg.weight,
      playTimeMinutes: game.bgg.maxtime || null,
      year: game.bgg.year,
      mechanics: game.bgg.mechanics ?? [],
      url: game.bggId ? `https://boardgamegeek.com/boardgame/${game.bggId}` : null,
    };
  }

  return data;
}

export function gameMatches(game, filters = {}) {
  const query = normalizeText(filters.query);
  if (query && !normalizeText(game.name).includes(query)) return false;
  if (filters.owner && normalizeText(game.owner) !== normalizeText(filters.owner)) return false;
  if (filters.category && !normalizeText(game.category).includes(normalizeText(filters.category))) return false;
  if (filters.players != null && (filters.players < game.players.min || filters.players > game.players.max)) return false;
  if (filters.bestForPlayers != null && (filters.bestForPlayers < game.bestFor.min || filters.bestForPlayers > game.bestFor.max)) return false;

  if (filters.cooperative != null) {
    const cooperative = (game.bgg?.mechanics ?? []).some(mechanic => /cooperative/i.test(mechanic))
      || /coop/i.test(game.category);
    if (cooperative !== filters.cooperative) return false;
  }

  if (filters.mechanic) {
    const mechanicQuery = normalizeText(filters.mechanic);
    if (!(game.bgg?.mechanics ?? []).some(mechanic => normalizeText(mechanic).includes(mechanicQuery))) return false;
  }

  const minMinutes = filters.minMinutes;
  const maxMinutes = filters.maxMinutes;
  if (minMinutes != null && (game.bgg?.mintime == null || game.bgg.mintime < minMinutes)) return false;
  if (maxMinutes != null && (game.bgg?.maxtime == null || game.bgg.maxtime > maxMinutes)) return false;
  const maxComplexity = filters.maxComplexity;
  if (maxComplexity != null && (game.bgg?.weight == null || game.bgg.weight > maxComplexity)) return false;

  return true;
}

export function normalizeGameName(value) {
  return normalizeText(value);
}
