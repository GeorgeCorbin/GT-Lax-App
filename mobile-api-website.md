# GT Lacrosse Mobile API (v1)

Read-only JSON API for the mobile app. Base path: `/api/v1`.

## Authentication

Every request needs a key, sent as either header:

```
x-api-key: <key>
Authorization: Bearer <key>
```

- Missing or wrong key: `401 {"success":false,"error":"Unauthorized"}`
- More than 120 requests/minute per key: `429` with `Retry-After: 60`
- Responses are `Cache-Control: private, no-store`; no CORS headers are sent (the app is not a browser).
- Keys are set server-side in `MOBILE_API_KEY` (comma-separated, so a new key can be added before the old one is retired). If it is unset, every request is rejected.
- Share the key over a secure channel only. Never commit it or paste it in email/chat history.

## Envelope

`{ "success": true, "data": ..., "count": n, "timestamp": "ISO" }`. Season-scoped endpoints also return `"season": "2025-26"`.
Errors: `{ "success": false, "error": "..." }`.

`?season=` takes a label like `2025-26`; omitted = most recent season; unknown label = empty `data`.
All asset URLs are returned absolute.

## Endpoints

| Endpoint | Notes |
|---|---|
| `GET /schedule?season=` | Games in date order |
| `GET /roster?season=` | Players for the season + `seasonStats` |
| `GET /players/{slug}` | One player + `careerStats[]` (one row per season, named columns) |
| `GET /articles?since=&limit=&offset=&type=&tag=&body=false` | Published only, newest first. `since` is ISO 8601 and matches `publishedAt` or `updatedAt` after it. `limit` max 200. |
| `GET /articles/{slug}` | Full article |
| `GET /venues`, `GET /opponents` | Reference data (lat/lng, conference, division, logo) |
| `GET /coaches`, `GET /staff` | Staff / student board |
| `GET /about?section=` | HTML sections: `about-us`, `history`, `recruitment`, `alumni`, `camps` |
| `GET /boxscore/{gameId}` | Per-player lines for Georgia Tech only |
| `GET /photos`, `GET /photos/{albumId}` | Photo albums |
| `GET /rankings?season=&poll=` | `{week, date, rankedTeams[{rank,team}]}` |
| `GET /standings?season=&conference=` | Manually maintained |
| `GET /stats?season=&top=` | Team record + leaders (pts, g, a, gb, ct, saves) |
| `GET /seasons` | Available seasons |

## Game object (`/schedule`)

```json
{
  "id": "…", "date": "2026-02-14",
  "dateTime": "2026-02-14T13:00:00-05:00", "timeZone": "America/New_York",
  "homeTeam": {"name": "Georgia Tech", "slug": "georgia-tech", "logoUrl": null},
  "awayTeam": {"name": "Georgia", "slug": "georgia", "logoUrl": null},
  "isHome": true, "isNeutral": false,
  "status": "final", "result": "W", "homeScore": 12, "awayScore": 11, "overtime": true,
  "eventType": "regular", "context": null, "isConference": true,
  "opponent": {"conference": "selc", "division": "north", "region": null},
  "venue": {"name": "Roe Stamps Field", "city": "Atlanta", "state": "GA", "latitude": 33.77, "longitude": -84.39, "timeZone": "America/New_York", "imageUrl": null},
  "coverageText": null, "coverageLink": null,
  "boxscoreUrl": null, "recapUrl": null, "photosUrl": null
}
```

- `status`: `scheduled` | `final` | `cancelled` | `postponed`. `result` is `W`/`L`/`T` only when final.
- `eventType`: `regular` | `SELC` | `MCLA`; `context` is the playoff round (e.g. `Quarters`) or null.
- Neutral-site games list Georgia Tech as `homeTeam` and set `isNeutral: true`, `isHome: false`.
- `dateTime` is date-only (`2026-02-14`) when no start time is known. `isConference`/`opponent` are null until the game is linked to an Opponent in the admin.
- `venue` falls back to the free-text location (name only, coordinates null) until a Venue is linked.

## Player object

`id, slug, name, firstName, lastName, number, position, positionCode (D|A|M|G|FO|LSM|SSDM), year (Fr|So|Jr|Sr|Gr), height, weight, hometown (city), state, highSchool, headshotUrl, bio, achievements[], bioUrl`

`hometown`/`state` are split from a single "City, ST" string; unrecognised formats return the whole string as `hometown` with `state: null`.
Stat columns: `gp gs g a pts sh sh% sog ppg ppa manDownG gb to ct foW foL fo foPct shotsAgainst saves savePct penMin`.

## Article object

`id, slug, title, publishedAt, publishedAtPrecision ("time"|"date"), updatedAt, author, featuredImageUrl, photoCredit, excerpt, body (HTML), type (news|recap|commitment|feature), category, tags[], featured, canonicalUrl, gameId, boxscoreUrl, photosUrl, recapUrl, player`

- Old `/bios/{slug}` links inside `body` are rewritten to `/roster/{slug}`, and relative links/images are made absolute.
- Articles migrated from the old site only have a date, so `publishedAt` is midnight UTC with `publishedAtPrecision: "date"`.
- `tags` includes the article `type` when it is not plain `news` (so `commitment` articles carry the `commitment` tag).

## Known limitations

- Box scores contain Georgia Tech players only; opponent lines are not stored (`opponentLinesAvailable: false`).
- Overtime is entered by hand in the admin game form; the box score XML ingest does not set it.
- Standings and rankings are entered by hand (Admin > Mobile Data).
- No webhooks. Poll `/articles?since=<last seen timestamp>` instead.

## Operations

1. Apply the migration: `npx prisma migrate deploy`
2. Set `MOBILE_API_KEY` (e.g. `openssl rand -base64 32`) and restart.
3. Enter reference data under Admin > Mobile Data (venues, opponents, staff, photo albums, rankings, standings), then link venue/opponent on each game in Admin > Games.
4. Rotate a key: set `MOBILE_API_KEY=old,new`, ship the app with `new`, then remove `old`.
