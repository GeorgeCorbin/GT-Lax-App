import { resolveAssetUrl } from '@/utils/apiClient';

export const DEFAULT_HEADSHOT_URL = 'https://gt-lax-app.web.app/players/images/headshot_default.png';

// ---------- Schedule ----------

type ApiTeam = { name: string; slug?: string; logoUrl?: string | null };

type ApiVenue = {
  name: string | null;
  city?: string | null;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  timeZone?: string | null;
  imageUrl?: string | null;
};

export type ApiGame = {
  id: string;
  date: string;
  dateTime: string | null;
  homeTeam: ApiTeam;
  awayTeam: ApiTeam;
  isHome: boolean;
  isNeutral: boolean;
  status: GameStatus;
  result: 'W' | 'L' | 'T' | null;
  homeScore: number | null;
  awayScore: number | null;
  overtime: boolean;
  eventType: string;
  context: string | null;
  isConference: boolean | null;
  isRegion?: boolean | null;
  opponent: { conference: string | null; division: string | null; region: string | null } | null;
  venue: ApiVenue | null;
  coverageText: string | null;
  coverageLink: string | null;
  boxscoreUrl: string | null;
  recapUrl: string | null;
  photosUrl: string | null;
};

export type GameStatus = 'scheduled' | 'final' | 'cancelled' | 'postponed';
export type EventType = 'regular' | 'SELC' | 'MCLA';

export type Game = {
  id: string;
  title: string;
  // ISO date-time. When the start time is unknown this is local noon on the game date and hasTime is false.
  pubDate: string;
  hasTime: boolean;
  awayTeam: string;
  homeTeam: string;
  awayLogoUrl: string | null;
  homeLogoUrl: string | null;
  awayScore: number | null;
  homeScore: number | null;
  status: GameStatus;
  result: 'W' | 'L' | 'T' | null;
  overtime: boolean;
  eventType: EventType;
  context: string | null;
  isHome: boolean;
  isNeutral: boolean;
  isConference: boolean | null;
  isRegion: boolean | null;
  opponentInfo: { conference: string | null; division: string | null; region: string | null } | null;
  venue: ApiVenue | null;
  coverageText: string | null;
  coverageLink: string | null;
  boxscoreUrl: string | null;
  recapUrl: string | null;
  photosUrl: string | null;
};

const toEventType = (value: string | null | undefined): EventType =>
  value === 'SELC' || value === 'MCLA' ? value : 'regular';

// Conference placeholder teams use the same keys as the bundled TBD logos (TBD_SELC / TBD_MCLA)
const teamName = (name: string, eventType: EventType): string =>
  eventType !== 'regular' && /tbd/i.test(name) ? `TBD_${eventType}` : name;

export const mapApiGame = (g: ApiGame): Game => {
  const eventType = toEventType(g.eventType);
  const awayTeam = teamName(g.awayTeam.name, eventType);
  const homeTeam = teamName(g.homeTeam.name, eventType);
  const hasTime = !!g.dateTime && g.dateTime.includes('T');
  const datePart = g.date || (g.dateTime ?? '').slice(0, 10);
  return {
    id: g.id,
    title: `${awayTeam} at ${homeTeam}`,
    pubDate: hasTime ? (g.dateTime as string) : `${datePart}T12:00:00`,
    hasTime,
    awayTeam,
    homeTeam,
    awayLogoUrl: resolveAssetUrl(g.awayTeam.logoUrl) ?? null,
    homeLogoUrl: resolveAssetUrl(g.homeTeam.logoUrl) ?? null,
    awayScore: g.awayScore ?? null,
    homeScore: g.homeScore ?? null,
    status: g.status,
    result: g.result ?? null,
    overtime: !!g.overtime,
    eventType,
    context: g.context ?? null,
    isHome: !!g.isHome,
    isNeutral: !!g.isNeutral,
    isConference: g.isConference ?? null,
    isRegion: g.isRegion ?? null,
    opponentInfo: g.opponent ?? null,
    venue: g.venue ? { ...g.venue, imageUrl: resolveAssetUrl(g.venue.imageUrl) } : null,
    coverageText: g.coverageText || null,
    coverageLink: g.coverageLink || null,
    boxscoreUrl: g.boxscoreUrl ?? null,
    recapUrl: g.recapUrl ?? null,
    photosUrl: g.photosUrl ?? null,
  };
};

// ---------- Players ----------

export type CareerStats = { headers: string[]; rows: string[][] } | null;

export type Player = {
  id: number;
  slug?: string;
  playerName: string;
  position: string;
  number: number;
  year: string;
  imageUrl: string;
  height: string | null;
  weight: string | null;
  hometown: string | null;
  state: string | null;
  highSchool: string | null;
  achievements: string[];
  careerStats: CareerStats;
};

export type ApiPlayer = {
  id: string;
  slug: string;
  name: string;
  number: number | null;
  position: string | null;
  positionCode: string | null;
  year: string | null;
  height: string | number | null;
  weight: string | number | null;
  hometown: string | null;
  state: string | null;
  highSchool: string | null;
  headshotUrl: string | null;
  achievements?: string[] | null;
  careerStats?: Record<string, any>[] | null;
};

const str = (v: string | number | null | undefined): string | null =>
  v === null || v === undefined || v === '' ? null : String(v);

export const mapApiPlayer = (p: ApiPlayer): Player => ({
  id: p.number as number,
  slug: p.slug,
  playerName: p.name,
  position: p.positionCode || p.position || '',
  number: p.number as number,
  year: p.year ?? '',
  imageUrl: resolveAssetUrl(p.headshotUrl) || DEFAULT_HEADSHOT_URL,
  height: str(p.height),
  weight: str(p.weight),
  hometown: p.hometown ?? null,
  state: p.state ?? null,
  highSchool: p.highSchool ?? null,
  achievements: p.achievements ?? [],
  careerStats: null,
});

const hasValue = (v: unknown): boolean => v !== null && v !== undefined && v !== '' && v !== '-' && Number(v) !== 0;

const CORE_COLUMNS: [string, string][] = [
  ['gp', 'gp'], ['gs', 'gs'], ['g', 'g'], ['a', 'a'], ['pts', 'pts'], ['sh', 'sh'], ['sh%', 'sh%'], ['gb', 'gb'],
];
const OPTIONAL_COLUMNS: [string, string][] = [
  ['fo', 'fo'], ['saves', 'sv'], ['savePct', 'sv%'], ['shotsAgainst', 'sa'],
];

const cell = (row: Record<string, any>, key: string): string => {
  if (key === 'fo') {
    if (row.fo !== null && row.fo !== undefined && row.fo !== '') return String(row.fo);
    return row.foW !== null && row.foW !== undefined ? `${row.foW}-${row.foL ?? 0}` : '-';
  }
  const v = row[key];
  return v === null || v === undefined || v === '' ? '-' : String(v);
};

// Convert the API's named-column career rows into the headers/rows table the player screen renders
export const mapCareerStats = (rows: Record<string, any>[] | null | undefined): CareerStats => {
  if (!rows || rows.length === 0) return null;
  const optional = OPTIONAL_COLUMNS.filter(([key]) =>
    rows.some((r) => (key === 'fo' ? hasValue(r.foW) || hasValue(r.foL) || hasValue(r.fo) : hasValue(r[key])))
  );
  const columns = [...CORE_COLUMNS, ...optional];
  return {
    headers: ['Year', ...columns.map(([, header]) => header)],
    rows: rows.map((r) => [String(r.season ?? r.year ?? r.label ?? ''), ...columns.map(([key]) => cell(r, key))]),
  };
};

// ---------- Articles ----------

export type ApiArticle = {
  id: string;
  slug: string;
  title: string;
  publishedAt: string;
  publishedAtPrecision?: 'time' | 'date';
  featuredImageUrl: string | null;
  photoCredit: string | null;
  body?: string | null;
  type?: string;
  tags?: string[];
  canonicalUrl: string;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Date-only articles are stored as midnight UTC, so read them in UTC to avoid showing the previous day
export const formatArticleDate = (iso: string, precision?: 'time' | 'date'): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const utc = precision === 'date';
  const month = utc ? d.getUTCMonth() : d.getMonth();
  const day = utc ? d.getUTCDate() : d.getDate();
  const year = utc ? d.getUTCFullYear() : d.getFullYear();
  return `${MONTHS[month]} ${day}, ${year}`;
};

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '\u2019', lsquo: '\u2018',
  rdquo: '\u201D', ldquo: '\u201C', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026',
};

export const decodeEntities = (s: string): string =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);

const stripTags = (s: string): string => s.replace(/<[^>]+>/g, '');

// Convert the API's article HTML into the markdown the article screen renders.
// /roster/{slug} links are kept relative so the app can deep-link to player profiles.
export const htmlToMarkdown = (html: string | null | undefined): string => {
  if (!html) return '';
  // Article bodies arrive as a whole page; keep only the article text (drops the title, date and gallery)
  const bodyStart = html.search(/<div[^>]*class="[^"]*article-body[^"]*"[^>]*>/i);
  const content = bodyStart >= 0 ? html.slice(bodyStart).replace(/^<div[^>]*>/i, '') : html;
  const md = content
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<a\s+[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, url, text) => {
      const label = stripTags(text).trim();
      return label ? `[${label}](${url})` : '';
    })
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, text) => {
      const label = stripTags(text).replace(/&nbsp;/g, ' ').trim();
      return label ? `\n\n${'#'.repeat(Number(level))} ${label}\n\n` : '';
    })
    .replace(/<(strong|b)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi, (_, _t, _a, text) => (stripTags(text).trim() ? `**${stripTags(text).trim()}**` : ''))
    .replace(/<(em|i)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi, (_, _t, _a, text) => (stripTags(text).trim() ? `*${stripTags(text).trim()}*` : ''))
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/(p|div|ul|ol|blockquote)>/gi, '\n\n');
  return decodeEntities(stripTags(md))
    .replace(/^[ \t]+/gm, '')
    .replace(/[ \t\u00A0]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

// ---------- Rankings ----------

export type Ranking = {
  week?: number;
  date: string;
  rankedTeams?: { rank: number; team: string }[];
};
