# AGENT.md

Guidance for agents making changes to this site. See `README.md` for how the user updates data.

## What this is
A static, dependency-free fantasy football recap site for one ESPN league. No build step, no npm, no server needed:
`index.html` loads plain `<script>` files (not ES modules) so it works when opened from disk via `file://`.
Keep it that way: do not introduce modules, `fetch()` of local files, a bundler, or a framework.

## Multi-league layout
One shared codebase, many leagues. Each league is a top-level folder (`recap/<league>/`) holding only `index.html` and `data/league.js`; shared code lives in `recap/css` and `recap/js` and is referenced as `../css/...`, `../js/...`. URLs are `/<league>/`. Leagues must never link to each other, and the root `index.html` must not list them. To add a league, copy `new-league-template/`. Any change to the league page markup must be made in every league's `index.html` and the template (they are identical). Never read or echo league data into other leagues' folders.

## Layout
| Path | Role |
|---|---|
| `<league>/data/league.js` | Only data source. `window.LEAGUE_DATA = <raw ESPN response or normalized object>;`. The user replaces this by hand. Never edit it by hand beyond what the user asks; do not commit/echo its contents (real league data). |
| `js/espn.js` | `normalizeData(raw)`: converts a raw ESPN response to `{name, season, teams, matchups}`; passes already-normalized data through. Skips byes and `winner === 'UNDECIDED'` games. |
| `js/stats.js` | Pure `analyze(data)` engine: standings, all-play, head-to-head, median records, schedule swap, streaks, luck, etc. No DOM. Works in browser and Node (UMD footer). |
| `js/app.js` | All UI: tab views (`views.*`), click/change handlers, state. Renders HTML strings into `#view`. |
| `css/style.css` | Dark theme styling. |
| `.claude/launch.json` (in the parent `fantasy/` folder) | Preview server config (`python3 -m http.server 8765`) for the `recap` folder; open `http://localhost:8765/<league>/`. |

## Normalized data model
```
teams:    [{id, name, owner, abbrev, seed}]
matchups: [{week, type: 'regular'|'winners'|'consolation'|'losers', home, away, homeScore, awayScore}]
```
Optional lineup data (enables the Lineups tab; absent = tab hidden, `analyze().lineups === null`):
```
lineups:    [{week, t: teamId, players: [{n: name, s: lineupSlotId, e: eligibleSlots[], p: points}]}]   // regular season, one per team-week
slotCounts: {slotId: count}   // from settings.rosterSettings.lineupSlotCounts
```
Slot ids: 20 = bench, 21 = IR (excluded from optimal lineups); any other slot with count > 0 is a starting slot. Optimal lineup = fill most-restrictive slots first with the highest eligible scorer (correct when eligibility sets are nested, as with QB/FLEX/OP). `lineups` come from per-week `mBoxscore&scoringPeriodId=N` requests, produced by the console snippet in the README; a player's actual points are `playerPoolEntry.appliedStatTotal`, and starters' points sum to the team's `totalPoints`.
ESPN mapping: `playoffTierType` NONE→regular, WINNERS_BRACKET→winners, WINNERS_CONSOLATION_LADDER→consolation, LOSERS_CONSOLATION_LADDER→losers.
Team name = `team.name` or `location + nickname`; owner from `members[].displayName` via `team.owners[0]`.

## Conventions
- Stat definitions (keep consistent, they are documented in the README): regular season only; median strictly above = W, below = L, equal = T; combined = matchup record + median record; in schedule swap, a week where the schedule owner played the score owner uses the schedule owner's own score as the opponent.
- Add new stats in `stats.js` (returned from `analyze`), then render them in `app.js`. Keep `stats.js` free of DOM code.
- Escape all user/ESPN-supplied text with `esc()` (via `name()`) before putting it in HTML.
- Match existing style; keep changes minimal. The playoff bracket tab and Finish column were intentionally removed; do not re-add them unprompted.
- Sorting on the Standings table is state-driven (`state.sort`, `th[data-sort]`); new sortable columns need an entry in the `keys` map in `views.standings`.

## Verifying changes
There is no test suite. After a change:
1. Syntax check: `node --check js/app.js js/stats.js js/espn.js` (one file per call).
2. Load the page (preview server above, or open `index.html`) and check the browser console for errors.
3. Click through every tab of at least one league and confirm it renders with that league's `data/league.js`.
4. For stats changes, sanity-check invariants: each team's games = number of weeks; all-play games = weeks × (teams − 1); head-to-head is symmetric (A's wins vs B = B's losses vs A); a team on its own schedule equals its actual record.

## Gotchas
- Mid-season data has undecided playoff games, so `winners` matchups may be absent and there is no champion yet; code must tolerate that.
- ESPN regular-season length varies; derive weeks from the data, never hardcode 14.
- The ESPN endpoint and response shape are unofficial and can change; `espn.js` is the only place that should know about them.
