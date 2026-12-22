# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Eze and Eli, together, choosing what to play from their shared board-game collection. They are the primary users. The job is picking a game that fits the people and time at the table, not cataloguing games in general.

## Product Purpose

Help Eze and Eli pick a game that fits tonight: player count, available time, complexity, and mood, or a random pick from the matching set. Success is a short path from opening the app to a title they can actually play.

## Positioning

This is a picker for one shared household collection, not a general board-game browser. It filters what they already own, using the sheet’s player ranges and “Best for” values plus BoardGameGeek facts, then can surprise them with one matching title.

## Operating Context

The collection lives in a published Google Sheet with columns for game name, owner, category, Best for, player count, and BGG ID. They open the web app, often on a phone, filter, and choose. The sheet is edited outside the app. BoardGameGeek supplies box art, rating, complexity, playtime, year, and mechanics when a BGG ID is present.

## Capabilities and Constraints

Confirmed constraints for future work:

- The Google Sheet is the source of truth.
- The UI is in Spanish.
- The app is read-only and does not write to the sheet.
- Owners are named exactly `Eze` and `Eli`.
- BoardGameGeek enrichment is part of the product.

Confirmed functionality:

- Search by title.
- Filters for Best for, player count, owner, category, complexity, time, cooperative/competitive mode, and mechanic.
- `Sorprendeme` picks a random game from the current matches.
- Cards show sheet data and, when available, BGG thumbnail, rating, complexity, and playtime. Thumbnails link to BoardGameGeek.
- The sheet loads first; BGG data arrives afterward and is cached in the browser. If BGG is unavailable, the app still works from the sheet and `bgg-data.json`.
- Games missing duration or complexity are left out of those filters rather than shown as safe matches.
- A few BGG IDs are overridden in code until the published sheet is corrected.
- Refresh reloads the sheet.
- The app can be installed as a PWA.
- A read-only MCP catalog can query the same collection for agents. MCP was not selected as a must-preserve constraint.

Technical facts:

- Vite frontend, Vercel deploy, `/api/bgg` proxy. `BGG_API_KEY` stays on the server.
- Production MCP URL documented in the repo: `https://juegos-woad.vercel.app/api/mcp`.

## Brand Commitments

- Product name: Juegos de Eze & Eli. Short name: Juegos.
- Spanish UI, including informal voseo already used in the interface (`Sorprendeme`, `Actualizar`, install help).
- Owner labels stay `Eze` and `Eli`.

## Evidence on Hand

- Published collection sheet, loaded by the app as CSV.
- `bgg-data.json` snapshot of BGG facts.
- PWA icons in `public/` (`icon-180.png`, `icon-192.png`, `icon-512.png`).
- No testimonials, press, usage metrics, or case studies. Do not fabricate them.

## Product Principles

1. Tonight’s table comes first: who is playing, how long they have, and how heavy a game they want.
2. The sheet is the source of truth. The app does not invent ownership or write back.
3. Show games they can actually play with the people present.
4. BGG facts enrich the pick. Missing BGG data must not block choosing from the sheet.
5. Keep the product for Eze and Eli, in Spanish, with their names as the owners.
