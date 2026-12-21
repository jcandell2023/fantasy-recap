# Fantasy Football Recap

Static site, no build step and no dependencies. One shared codebase serves any number of leagues; each league is its own folder with its own data and its own URL:

```
recap/
  index.html              neutral landing page (does not list or link to leagues)
  css/  js/               shared code used by every league
  bpbg/                   -> https://<host>/bpbg/
    index.html
    data/league.js        this league's current-season data
    data/history.js       past seasons (optional; `window.LEAGUE_HISTORY = null;` if none)
```
Tabs: Standings, Head to Head, Median Scoring, Schedule Swap, Lineups (only if lineup data is included), More Stats, History (only if past seasons are included).
Leagues are not linked from anywhere and pages are marked `noindex`; anyone with a league's URL can view it, so treat the URL as the "password".

## Adding a league
1. Copy an existing league folder (e.g. `bpbg/`) to a new folder named for the league (this becomes the URL, e.g. `smithfamily`; use lowercase letters, numbers, dashes).
2. Put that league's data in the new folder's `data/league.js` (see below) and set `data/history.js` to `window.LEAGUE_HISTORY = null;` (or add past seasons, see below).
3. Publish the whole `recap/` folder. Share `https://<host>/smithfamily/` (keep the trailing slash).

## Updating the data

Each league's data lives in one file: `<league>/data/league.js`. To refresh it:

1. Log in to ESPN in your browser, then open
   `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/<YEAR>/segments/0/leagues/<LEAGUE_ID>?view=mTeam&view=mMatchupScore&view=mSettings`
   (the league id is in your league's URL: `...?leagueId=123456`).
2. Copy the JSON the page shows.
3. Replace the contents of `<league>/data/league.js` with:
   ```js
   window.LEAGUE_DATA = <paste the JSON here>;
   ```
4. Reload the page.

### Including lineup data (enables the Lineups tab)
Lineups come from a different ESPN view (`mBoxscore`) that must be requested once per week, so use this browser-console snippet instead of steps 1-3. Open any `fantasy.espn.com` page while logged in, open the developer console, edit the two values on the first line, paste, and run. It downloads a ready-made `league.js`; move it into the league's `data/` folder, replacing the old file.

```js
(async () => {
  const LEAGUE_ID = 'YOUR_LEAGUE_ID', YEAR = 2026;
  const base = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${YEAR}/segments/0/leagues/${LEAGUE_ID}`;
  const get = async (q) => { const r = await fetch(`${base}?${q}`, { credentials: 'include' }); if (!r.ok) throw new Error(r.status + ' ' + q); return r.json(); };
  const main = await get('view=mTeam&view=mMatchupScore&view=mSettings');
  const weeks = [...new Set(main.schedule.filter((m) => m.playoffTierType === 'NONE' && m.winner !== 'UNDECIDED').map((m) => m.matchupPeriodId))];
  const lineups = [];
  for (const week of weeks) {
    const j = await get(`view=mBoxscore&scoringPeriodId=${week}`);
    j.schedule.filter((m) => m.matchupPeriodId === week).forEach((m) => ['home', 'away'].forEach((side) => {
      const r = m[side] && m[side].rosterForCurrentScoringPeriod; if (!r) return;
      lineups.push({ week, t: m[side].teamId, players: r.entries.map((e) => ({ n: e.playerPoolEntry.player.fullName, s: e.lineupSlotId, e: e.playerPoolEntry.player.eligibleSlots, p: e.playerPoolEntry.appliedStatTotal })) });
    }));
  }
  const out = { seasonId: main.seasonId, teams: main.teams, members: main.members, schedule: main.schedule,
    settings: { name: main.settings.name, rosterSettings: { lineupSlotCounts: main.settings.rosterSettings.lineupSlotCounts } }, lineups };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['window.LEAGUE_DATA = ' + JSON.stringify(out) + ';\n'], { type: 'text/javascript' }));
  a.download = 'league.js'; document.body.appendChild(a); a.click(); a.remove();
  console.log('Downloaded league.js. Weeks:', weeks.length, 'team-weeks of lineups:', lineups.length);
})();
```
Without lineup data the Lineups tab is simply hidden. Efficiency = points scored ÷ best possible lineup (judged after the fact from each player's eligible slots; IR players excluded; regular season only).

The raw ESPN response is used as-is; the page converts it itself (`js/espn.js`). Games not yet played are ignored, so you can refresh mid-season.

### Past seasons (enables the History tab)
Past seasons use the same three views, one request per year (ESPN's current API only has seasons from 2018 on). Run this once a year after the season ends, the same way as the lineup snippet (logged in on a `fantasy.espn.com` page, edit the first line). It downloads `history.js`; put it in the league's `data/` folder. Years that fail to load are skipped. Each season is trimmed to the few fields the tab needs (~15 KB per year).

```js
(async () => {
  const LEAGUE_ID = 'YOUR_LEAGUE_ID', FIRST = 2018, LAST = new Date().getFullYear() - 1;
  const out = {};
  for (let y = FIRST; y <= LAST; y++) {
    try {
      const r = await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${LEAGUE_ID}?view=mTeam&view=mMatchupScore&view=mSettings`, { credentials: 'include' });
      if (!r.ok) throw new Error(r.status);
      let j = await r.json(); if (Array.isArray(j)) j = j[0];
      out[y] = { seasonId: j.seasonId, settings: { name: j.settings.name },
        teams: j.teams.map((t) => ({ id: t.id, name: t.name, location: t.location, nickname: t.nickname, abbrev: t.abbrev, owners: t.owners, playoffSeed: t.playoffSeed, rankCalculatedFinal: t.rankCalculatedFinal })),
        members: (j.members || []).map((m) => ({ id: m.id, displayName: m.displayName, firstName: m.firstName, lastName: m.lastName })),
        schedule: j.schedule.map((m) => ({ matchupPeriodId: m.matchupPeriodId, playoffTierType: m.playoffTierType, winner: m.winner,
          home: m.home && { teamId: m.home.teamId, totalPoints: m.home.totalPoints }, away: m.away && { teamId: m.away.teamId, totalPoints: m.away.totalPoints } })) };
      console.log('ok', y);
    } catch (e) { console.warn('skipped', y, e.message); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['window.LEAGUE_HISTORY = ' + JSON.stringify(out) + ';\n'], { type: 'text/javascript' }));
  a.download = 'history.js'; document.body.appendChild(a); a.click(); a.remove();
})();
```
Managers are matched across years by ESPN display name, so someone who changes their ESPN username shows up as two people. A season only appears once it has a decided final.

### Hand-built format (optional)
```json
{ "name": "My League", "season": 2025,
  "teams": [{"id":1,"name":"Team","owner":"Me","seed":1}],
  "matchups": [{"week":1,"type":"regular","home":1,"away":2,"homeScore":101.2,"awayScore":99.8}] }
```
`type` is `regular`, `winners` (playoff bracket), `consolation` or `losers`.

## Notes / assumptions
- Standings, all-play, median and schedule swap use regular-season weeks only.
- Median: strictly above the weekly median = win, below = loss, equal = tie. "Combined" = matchup record + median record.
- Schedule swap: in weeks the schedule owner played you, you face the owner's score instead.
- The champion banner on Standings appears only once the final is played (playoff games count only when decided).
