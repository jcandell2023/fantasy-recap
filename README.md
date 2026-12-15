# Fantasy Football Recap

Static site, no build step and no dependencies. Open `index.html` in a browser (or serve the folder).
Tabs: Standings, Head to Head, Median Scoring, Schedule Swap, More Stats.

## Updating the data

All data lives in one file: `data/league.js`. To refresh it:

1. Log in to ESPN in your browser, then open
   `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/<YEAR>/segments/0/leagues/<LEAGUE_ID>?view=mTeam&view=mMatchup&view=mSettings&view=mStandings&view=mStatus`
   (the league id is in your league's URL: `...?leagueId=123456`).
2. Copy the JSON the page shows.
3. Replace the contents of `data/league.js` with:
   ```js
   window.LEAGUE_DATA = <paste the JSON here>;
   ```
4. Reload the page.

The raw ESPN response is used as-is; the page converts it itself (`js/espn.js`). Games not yet played are ignored, so you can refresh mid-season.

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
