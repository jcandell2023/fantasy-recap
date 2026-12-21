(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
  const recStr = (r) => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;
  const signed = (x, d = 1) => `<span class="${x > 0.005 ? 'pos' : x < -0.005 ? 'neg' : ''}">${x > 0 ? '+' : ''}${x.toFixed(d)}</span>`;

  let data, A, H = []; // H = completed seasons for the History tab, newest first
  const state = { tab: 'standings', sort: { key: 'rank', dir: -1 }, swapScore: null, swapSched: null, h2hA: null, h2hB: null, luTeam: null, luWeek: null, histYear: null, hsort: { m: null, s: null } };

  const tabs = [
    ['standings', 'Standings'], ['h2h', 'Head to Head'],
    ['median', 'Median Scoring'], ['swap', 'Schedule Swap'], ['lineups', 'Lineups'], ['stats', 'More Stats'], ['history', 'History'],
  ];

  const name = (id) => esc(A.byId[id].name);
  const heat = (p) => { // p in [0,1] -> background colour
    const hue = p >= 0.5 ? 140 : 5, a = Math.abs(p - 0.5) * 2;
    return `background:hsl(${hue} 55% ${18 + a * 18}%)`;
  };
  const chips = (games) => `<div class="chips">${games.map((g) =>
    `<span class="chip ${g.res}" title="Wk ${g.week}">${g.res}</span>`).join('')}</div>`;

  // ---------- views
  const views = {
    standings() {
      const champ = A.champion != null
        ? `<div class="panel banner"><div class="trophy">🏆</div><div><div class="muted small">${esc(data.season || '')} CHAMPION</div>
           <h2>${name(A.champion)}</h2><div class="muted">${esc(A.byId[A.champion].owner)} · beat ${name(A.runnerUp)} in the final</div></div></div>` : '';
      const comb = (r) => { const m = A.medianRec[r.id]; return { w: r.w + m.w, l: r.l + m.l, t: r.t + m.t }; };
      const keys = {
        rank: (r) => -r.rank, team: (r) => A.byId[r.id].name.toLowerCase(), record: (r) => A.pct(r),
        pf: (r) => r.pf, pa: (r) => r.pa, allplay: (r) => A.pct(A.allPlay[r.id]), median: (r) => A.pct(comb(r)),
      };
      const { key, dir } = state.sort, kf = keys[key];
      const sorted = [...A.table].sort((x, y) => (kf(x) > kf(y) ? 1 : kf(x) < kf(y) ? -1 : 0) * dir || x.rank - y.rank);
      const th = (k, label, cls = '', title = '') => `<th class="sortable ${cls}" data-sort="${k}" title="${title}">${label}${key === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
      const rows = sorted.map((r) => {
        const t = A.byId[r.id], ap = A.allPlay[r.id], md = A.medianRec[r.id];
        return `<tr><td>${r.rank}</td><td class="l"><b>${esc(t.name)}</b> <span class="muted small">${esc(t.owner)}</span></td>
          <td>${recStr(r)}</td><td>${f2(r.pf)}</td><td>${f2(r.pa)}</td><td>${recStr(ap)}</td><td>${recStr({ w: r.w + md.w, l: r.l + md.l, t: r.t + md.t })}</td></tr>`;
      }).join('');
      return `${champ}<div class="panel scroll"><table class="stick2"><thead><tr>${th('rank', '#')}${th('team', 'Team', 'l')}${th('record', 'Record')}${th('pf', 'PF')}${th('pa', 'PA')}
        ${th('allplay', 'All-Play', '', 'Record if you played every team every week')}${th('median', 'w/ Median', '', 'Matchup record + median record')}</tr></thead>
        <tbody>${rows}</tbody></table></div>
        <p class="muted small">Sorted by win % then points for. Regular season only.</p>`;
    },

    h2h() {
      const sel = state.h2hA != null && state.h2hB != null ? [state.h2hA, state.h2hB] : null;
      const head = A.table.map((r) => `<th class="rot" title="${esc(A.byId[r.id].name)}"><div>${name(r.id)}</div></th>`).join('');
      const body = A.table.map((ra) => {
        const cells = A.table.map((rb) => {
          if (ra.id === rb.id) return '<td class="diag">–</td>';
          const r = A.h2h[ra.id][rb.id], p = A.pct(r);
          const on = sel && sel[0] === ra.id && sel[1] === rb.id ? ' sel' : '';
          return `<td class="cell${on}" style="${heat(p)}" data-a="${ra.id}" data-b="${rb.id}">${recStr(r)}</td>`;
        }).join('');
        const ap = A.allPlay[ra.id];
        return `<tr><td class="l"><b>${name(ra.id)}</b></td>${cells}<td><b>${recStr(ap)}</b></td><td>${f1(A.pct(ap) * 100)}%</td></tr>`;
      }).join('');
      let detail = '<p class="muted">Click any cell to see the week-by-week breakdown.</p>';
      if (sel) {
        const r = A.h2h[sel[0]][sel[1]];
        detail = `<h3>${name(sel[0])} vs ${name(sel[1])}: ${recStr(r)}</h3>
          <table><thead><tr><th>Week</th><th class="l">${name(sel[0])}</th><th class="l">${name(sel[1])}</th><th>Margin</th><th></th></tr></thead><tbody>
          ${r.games.map((g) => `<tr><td>${g.week}</td><td class="l">${f2(g.a)}</td><td class="l">${f2(g.b)}</td><td>${signed(g.a - g.b, 2)}</td><td><span class="chip ${g.res}">${g.res}</span></td></tr>`).join('')}</tbody></table>`;
      }
      return `<div class="panel scroll"><p class="muted small" style="margin-top:0">Each row is that team's record if it had played the column team every single week. Green = winning record against that team.</p>
        <table class="matrix"><thead><tr><th></th>${head}<th>All-Play</th><th>Win %</th></tr></thead><tbody>${body}</tbody></table></div>
        <div class="panel" id="h2h-detail">${detail}</div>`;
    },

    median() {
      const comb = (id) => { const a = A.standings[id], m = A.medianRec[id]; return { w: a.w + m.w, l: a.l + m.l, t: a.t + m.t }; };
      const order = [...A.ids].sort((a, b) => A.pct(comb(b)) - A.pct(comb(a)) || A.standings[b].pf - A.standings[a].pf);
      const rows = order.map((id, i) => {
        const md = A.medianRec[id], act = A.standings[id];
        return `<tr><td>${i + 1}</td><td class="l"><b>${name(id)}</b></td><td><b>${recStr(comb(id))}</b></td><td>${recStr(act)}</td><td>${recStr(md)}</td>
          <td class="l">${chips(md.games)}</td></tr>`;
      }).join('');
      const meds = A.weeks.map((w) => `<th>${w}</th>`).join('');
      return `<div class="panel scroll"><p class="muted small" style="margin-top:0">Each week you play your normal matchup <i>and</i> get a win for beating the league median score (a loss for being below it). Combined = matchup record + median record (two games per week), sorted by combined win %.</p>
        <table class="stick2"><thead><tr><th>#</th><th class="l">Team</th><th title="Matchup record + median record">Combined</th><th>Matchup</th><th>Median</th><th class="l">Median, week by week</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="panel scroll"><h3>Weekly median score</h3><table class="heat"><thead><tr>${meds}</tr></thead><tbody><tr>${A.weeks.map((w) => `<td>${f1(A.weekMedian[w])}</td>`).join('')}</tr></tbody></table></div>`;
    },

    swap() {
      const opts = (cur) => A.table.map((r) => `<option value="${r.id}" ${r.id === cur ? 'selected' : ''}>${name(r.id)}</option>`).join('');
      const s = state.swapScore, c = state.swapSched;
      const r = A.swapMatrix[s][c], actual = A.standings[s];
      const sameTeam = s === c;
      const games = r.games.map((g) => `<tr><td>${g.week}</td><td>${f2(g.pts)}</td><td class="l">${name(g.opp)}${g.opp === c && A.opp[c][g.week] === s ? ' <span class="muted small">(schedule owner)</span>' : ''}</td><td>${f2(g.oppPts)}</td><td><span class="chip ${g.res}">${g.res}</span></td></tr>`).join('');
      const head = A.table.map((x) => `<th class="rot"><div>${name(x.id)}</div></th>`).join('');
      const avgRow = A.table.map((cx) => `<td><b>${f1(mean(A.ids.map((a) => A.swapMatrix[a][cx.id].w + A.swapMatrix[a][cx.id].t / 2)))}</b></td>`).join('');
      const body = A.table.map((ra) => `<tr><td class="l"><b>${name(ra.id)}</b></td>${A.table.map((rb) => {
        const m = A.swapMatrix[ra.id][rb.id];
        const cls = (ra.id === rb.id ? ' actual' : '') + (ra.id === s && rb.id === c ? ' sel' : '');
        return `<td class="cell${cls}" style="${heat(A.pct(m))}" data-s="${ra.id}" data-c="${rb.id}">${m.w + m.t / 2}</td>`;
      }).join('')}</tr>`).join('');
      return `<div class="panel"><div class="controls">
          <label>Use scores of<select id="swapScore">${opts(s)}</select></label>
          <label>Against schedule of<select id="swapSched">${opts(c)}</select></label></div>
        <div class="big">${name(s)} would be ${recStr(r)}${sameTeam ? '' : ` <span class="muted small">(actual ${recStr(actual)})</span>`}</div>
        <p class="muted small">Same weekly scores, but facing the opponents ${name(c)} faced each week. In weeks ${name(c)} played ${name(s)}, ${name(s)} faces ${name(c)}'s score instead.</p>
        <div class="scroll"><table><thead><tr><th>Week</th><th>Your pts</th><th class="l">Opponent</th><th>Opp pts</th><th></th></tr></thead><tbody>${games}</tbody></table></div></div>
        <div class="panel scroll"><h3>Every team on every schedule (wins)</h3>
        <p class="muted small" style="margin-top:0">Rows = whose scores, columns = whose schedule. Gold outline = real life. Bottom row = average wins any team would get on that schedule (lower = harder schedule). Click a cell to load it above.</p>
        <table class="matrix"><thead><tr><th></th>${head}</tr></thead><tbody>${body}<tr><td class="l muted">Avg wins</td>${avgRow}</tr></tbody></table></div>`;
    },

    lineups() {
      const LU = A.lineups;
      if (!LU) return '<div class="panel">No lineup data in this league\'s file.</div>';
      const order = [...A.ids].sort((a, b) => LU.byTeam[b].eff - LU.byTeam[a].eff);
      const lo = 0.6, effHeat = (e) => heat(Math.max(0, Math.min(1, (e - lo) / (1 - lo))));
      const wks = A.weeks.filter((w) => LU.rows.some((r) => r.week === w));
      const sel = state.luTeam != null && LU.byTeam[state.luTeam] ? LU.byTeam[state.luTeam].weeks[state.luWeek] : null;
      const rows = order.map((id, i) => {
        const t = LU.byTeam[id];
        const cells = wks.map((w) => {
          const x = t.weeks[w]; if (!x) return '<td>–</td>';
          const cls = 'lucell' + (x.winLost ? ' lostwin' : '') + (sel && sel === x ? ' sel' : '');
          return `<td class="${cls}" data-lt="${id}" data-lw="${w}" style="${effHeat(x.eff)}" title="${f1(x.actual)} of ${f1(x.optimal)}${x.winLost ? ' – a better lineup would have won' : ''}">${Math.round(x.eff * 100)}</td>`;
        }).join('');
        return `<tr><td>${i + 1}</td><td class="l"><b>${name(id)}</b></td><td><b>${f1(t.eff * 100)}%</b></td><td>${f1(t.actual)}</td><td>${f1(t.optimal)}</td>
          <td>${f1(t.left)}</td><td>${t.winsLost}</td>${cells}</tr>`;
      }).join('');

      const SLOT = { 0: 'QB', 2: 'RB', 3: 'RB/WR', 4: 'WR', 5: 'WR/TE', 6: 'TE', 7: 'OP', 16: 'D/ST', 17: 'K', 20: 'Bench', 21: 'IR', 23: 'FLEX' };
      const slot = (n) => SLOT[n] || `Slot ${n}`;
      let detail = '<p class="muted" style="margin:0">Click any week to see that lineup and the best one.</p>';
      if (sel) {
        const best = new Set(sel.picks.map((p) => p.player));
        const isStarter = (p) => p.s !== 20 && p.s !== 21;
        const started = sel.players.filter(isStarter).sort((a, b) => a.s - b.s);
        const startedSet = new Set(started);
        const benched = sel.players.filter((p) => !isStarter(p)).sort((a, b) => b.p - a.p);
        const row = (label, p, cls = '') => `<tr><td class="l muted">${label}</td><td class="l ${cls}">${esc(p.n)}</td><td class="${cls}">${f2(p.p)}</td></tr>`;
        const won = sel.oppScore != null ? sel.actual > sel.oppScore : null;
        const result = sel.opp == null ? '' : `${won ? 'Won' : 'Lost'} ${f2(sel.actual)}–${f2(sel.oppScore)} vs ${name(sel.opp)}. `
          + (sel.winLost ? `<b class="pos">The best lineup (${f2(sel.optimal)}) would have won this game.</b>` : '');
        detail = `<h3>${name(state.luTeam)} · Week ${state.luWeek} · ${f1(sel.eff * 100)}% efficient</h3>
          <p style="margin-top:0">${result}</p>
          <div class="grid">
            <div><h3>Actual lineup (${f2(sel.actual)})</h3><table><tbody>
              ${started.map((p) => row(slot(p.s), p, best.has(p) ? '' : 'neg')).join('')}
              ${benched.map((p) => row('Bench', p, best.has(p) ? 'pos' : 'muted')).join('')}</tbody></table>
              <p class="muted small">Red = started but not in the best lineup. Green = benched but should have started.</p></div>
            <div><h3>Best possible lineup (${f2(sel.optimal)})</h3><table><tbody>
              ${sel.picks.map((x) => row(slot(x.slot), x.player, startedSet.has(x.player) ? '' : 'pos')).join('')}</tbody></table></div>
          </div>`;
      }

      const lst = (arr, fn, attr) => `<ol class="rank">${arr.slice(0, 5).map((x) => `<li ${attr ? `class="clickable" data-lt="${x.id}" data-lw="${x.week}"` : ''}>${fn(x)}</li>`).join('')}</ol>`;
      const worstWeeks = [...LU.rows].sort((a, b) => (b.optimal - b.actual) - (a.optimal - a.actual));
      const bestWeeks = [...LU.rows].sort((a, b) => b.eff - a.eff || b.actual - a.actual);
      const lostGames = LU.rows.filter((x) => x.winLost).sort((a, b) => (b.optimal - b.oppScore) - (a.optimal - a.oppScore));
      return `<div class="panel scroll"><p class="muted small" style="margin-top:0">Efficiency = points you scored ÷ the most points your roster could have scored with the best legal lineup that week. Wins lost = games you lost that your best lineup would have won. Weekly cells are efficiency %; <span class="gold">gold outlined</span> cells are games a better lineup would have won. Click a cell for details.</p>
        <table class="stick2"><thead><tr><th>#</th><th class="l">Team</th><th>Eff</th><th>Pts</th><th>Best</th><th title="Best minus actual">Left</th><th title="Games lost that a perfect lineup would have won">Wins lost</th>${wks.map((w) => `<th>${w}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody></table></div>
        <div class="panel" id="lu-detail">${detail}</div>
        <div class="grid">
          <div class="panel"><h3>Games lost to lineup mistakes (${lostGames.length})</h3>${lostGames.length ? `<ol class="rank">${lostGames.slice(0, 12).map((x) => `<li class="clickable" data-lt="${x.id}" data-lw="${x.week}">${name(x.id)} <span class="muted small">wk ${x.week} vs ${name(x.opp)}</span><br><span class="muted small">Lost ${f2(x.actual)}–${f2(x.oppScore)}; best lineup ${f2(x.optimal)}</span></li>`).join('')}</ol>` : '<p class="muted">None.</p>'}</div>
          <div class="panel"><h3>Worst start/sit decisions</h3>${lst(LU.worstSwaps, (x) => `${name(x.id)} <span class="muted small">wk ${x.week}</span><br><span class="muted small">Started ${esc(x.swap.started)} (${f1(x.swap.startedPts)}) over ${esc(x.swap.benched)} (${f1(x.swap.benchedPts)})</span><span class="v">−${f1(x.swap.gain)}</span>`, true)}</div>
          <div class="panel"><h3>Most points left on the bench (one week)</h3>${lst(worstWeeks, (x) => `${name(x.id)} <span class="muted small">wk ${x.week}</span><span class="v">−${f1(x.optimal - x.actual)}</span>`, true)}</div>
          <div class="panel"><h3>Most efficient weeks</h3>${lst(bestWeeks, (x) => `${name(x.id)} <span class="muted small">wk ${x.week}</span><span class="v">${f1(x.eff * 100)}%</span>`, true)}</div>
        </div>`;
    },

    history() {
      const S = H.find((x) => x.season === state.histYear) || H[0], SA = S.A;
      const nm = (X, id) => esc(X.A.byId[id].name), ow = (X, id) => esc(X.A.byId[id].owner || '');
      const champRows = H.map((X) => {
        const c = X.A.champion;
        return `<tr class="clickable${X === S ? ' picked' : ''}" data-hy="${X.season}"><td class="l">${X.season}</td>
          <td class="l">🏆 <b>${nm(X, c)}</b> <span class="muted small">${ow(X, c)}</span></td></tr>`;
      }).join('');

      const M = {};
      H.forEach((X) => X.A.ids.forEach((id) => {
        const t = X.A.byId[id], key = t.owner || t.name, st = X.A.standings[id];
        const m = M[key] || (M[key] = { name: key, seasons: 0, titles: [], finals: 0, playoffs: 0, w: 0, l: 0, t: 0 });
        m.seasons++; m.w += st.w; m.l += st.l; m.t += st.t;
        if (X.A.playoffTeams.has(id)) m.playoffs++;
        if (id === X.A.champion) m.titles.push(X.season);
        if (id === X.A.champion || id === X.A.runnerUp) m.finals++;
      }));
      const hth = (g, k, label, cls = '', title = '') => { const c = state.hsort[g]; return `<th class="sortable ${cls}" data-hs="${g}:${k}" title="${title}">${label}${c && c.key === k ? (c.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`; };
      const hsort = (g, arr, keys) => {
        const c = state.hsort[g], kf = c && keys[c.key];
        return kf ? [...arr].sort((x, y) => (kf(x) > kf(y) ? 1 : kf(x) < kf(y) ? -1 : 0) * c.dir) : arr;
      };
      const mgrs = Object.values(M).sort((a, b) => b.titles.length - a.titles.length || b.finals - a.finals || A.pct(b) - A.pct(a));
      const mrows = hsort('m', mgrs, { name: (m) => m.name.toLowerCase(), titles: (m) => m.titles.length, finals: (m) => m.finals, playoffs: (m) => m.playoffs / m.seasons, record: (m) => A.pct(m), pct: (m) => A.pct(m) }).map((m) =>
        `<tr><td class="l"><b>${esc(m.name)}</b></td><td>${m.titles.length}${m.titles.length ? ` <span class="muted small">(${m.titles.sort().join(', ')})</span>` : ''}</td>
          <td>${m.finals}</td><td>${m.playoffs}/${m.seasons}</td><td>${recStr(m)}</td><td>${f1(A.pct(m) * 100)}%</td></tr>`).join('');

      const ranked = SA.teams.every((t) => t.finalRank);
      const base = ranked ? [...SA.teams].sort((a, b) => a.finalRank - b.finalRank).map((t) => SA.standings[t.id]) : SA.table;
      const order = hsort('s', base, { final: (r) => SA.byId[r.id].finalRank || 99, reg: (r) => r.rank, team: (r) => SA.byId[r.id].name.toLowerCase(), record: (r) => SA.pct(r), pf: (r) => r.pf, pa: (r) => r.pa, playoffs: (r) => (SA.playoffTeams.has(r.id) ? 1 : 0) });
      const srows = order.map((r) => {
        const t = SA.byId[r.id];
        return `<tr><td>${ranked ? t.finalRank : '–'}</td><td>${r.rank}</td><td class="l"><b>${esc(t.name)}</b> <span class="muted small">${esc(t.owner)}</span></td>
          <td>${recStr(r)}</td><td>${f2(r.pf)}</td><td>${f2(r.pa)}</td><td>${SA.playoffTeams.has(r.id) ? '✓' : ''}</td></tr>`;
      }).join('');

      const seed = (id) => SA.standings[id].seed;
      const side = (id, pts, win) => `<div class="side ${win ? 'w' : 'l'}"><span><span class="seed">${seed(id)}</span>${nm(S, id)}</span><span>${f2(pts)}</span></div>`;
      const game = (m) => {
        const hw = m.homeScore >= m.awayScore;
        const [a, b] = seed(m.home) <= seed(m.away) ? [[m.home, m.homeScore, hw], [m.away, m.awayScore, !hw]] : [[m.away, m.awayScore, !hw], [m.home, m.homeScore, hw]];
        return `<div class="game">${side(...a)}${side(...b)}</div>`;
      };
      const n = SA.rounds.length;
      const cols = SA.rounds.map((ms, i) => {
        const label = i === n - 1 ? 'Championship' : i === n - 2 ? 'Semifinals' : i === n - 3 ? 'Quarterfinals' : `Round ${i + 1}`;
        let byes = '';
        if (i === 0 && SA.rounds[1]) {
          const played = new Set(ms.flatMap((m) => [m.home, m.away]));
          const next = [...new Set(SA.rounds[1].flatMap((m) => [m.home, m.away]))].filter((id) => !played.has(id)).sort((a, b) => seed(a) - seed(b));
          byes = next.map((id) => `<div class="game bye"><div class="side"><span><span class="seed">${seed(id)}</span>${nm(S, id)}</span><span class="muted">BYE</span></div></div>`).join('');
        }
        return `<div class="round"><h4>${label}</h4><div class="games">${byes}${ms.map(game).join('')}</div></div>`;
      }).join('');
      const trophy = `<div class="round"><h4>Champion</h4><div class="games"><div class="game"><div class="side w">🏆 ${nm(S, SA.champion)}</div></div></div></div>`;

      return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(380px,1fr))">
          <div class="panel scroll"><h3>Champions</h3><table><thead><tr><th class="l">Year</th><th class="l">Champion</th></tr></thead><tbody>${champRows}</tbody></table>
            <p class="muted small">Click a year to see that season below.</p></div>
          <div class="panel scroll"><h3>Managers (matched by owner name)</h3><table><thead><tr>${hth('m', 'name', 'Manager', 'l')}${hth('m', 'titles', 'Titles')}${hth('m', 'finals', 'Finals')}${hth('m', 'playoffs', 'Playoffs')}${hth('m', 'record', 'Reg. season')}${hth('m', 'pct', 'Win %')}</tr></thead><tbody>${mrows}</tbody></table></div>
        </div>
        <div class="panel" id="hist-detail" style="margin-top:16px"><h2>${S.season} season</h2>
          <div class="scroll"><table class="stick2"><thead><tr>${hth('s', 'final', 'Final', '', 'Final finish (from ESPN)')}${hth('s', 'reg', 'Reg.', '', 'Regular season rank')}${hth('s', 'team', 'Team', 'l')}${hth('s', 'record', 'Record')}${hth('s', 'pf', 'PF')}${hth('s', 'pa', 'PA')}${hth('s', 'playoffs', 'Playoffs')}</tr></thead><tbody>${srows}</tbody></table></div>
          <h3 style="margin-top:18px">Playoff bracket</h3>
          ${n ? `<div class="bracket">${cols}${trophy}</div><p class="muted small">Numbers are playoff seeds. Winners bracket only.</p>` : '<p class="muted">No playoff games in the data.</p>'}
        </div>`;
    },

    stats() {
      const top = (arr, n, fn) => `<ol class="rank">${arr.slice(0, n).map((x) => `<li>${fn(x)}</li>`).join('')}</ol>`;
      const tw = (x) => `${name(x.id)} <span class="muted small">wk ${x.week}</span><span class="v">${f2(x.pts)}</span>`;
      const gm = (g) => `${name(g.winner)} over ${name(g.loser)} <span class="muted small">wk ${g.week}</span><span class="v">${f2(g.winPts)}–${f2(g.losePts)}</span>`;
      const byP = (key, dir = -1) => [...A.ids].sort((a, b) => dir * (A.profile[a][key] - A.profile[b][key]));
      const luckOrder = byP('luck');
      const luckRows = luckOrder.map((id) => `<tr><td class="l">${name(id)}</td><td>${f1(A.standings[id].w + A.standings[id].t / 2)}</td><td>${f1(A.profile[id].expectedWins)}</td><td>${signed(A.profile[id].luck)}</td></tr>`).join('');
      const maxStreak = (k) => [...A.ids].sort((a, b) => A.streaks[b][k] - A.streaks[a][k]);
      const cons = byP('sd', 1);
      const wkHead = A.weeks.map((w) => `<th>${w}</th>`).join('');
      const all = A.teamScores || A.topScores.map((x) => x.pts), lo = Math.min(...all), hi = Math.max(...all);
      const heatRows = A.table.map((r) => `<tr><td class="l">${name(r.id)}</td>${A.weeks.map((w) => {
        const v = A.score[r.id][w]; return `<td style="${heat((v - lo) / (hi - lo))}" title="vs ${name(A.opp[r.id][w])}">${f1(v)}</td>`;
      }).join('')}<td><b>${f1(A.profile[r.id].avg)}</b></td></tr>`).join('');
      const rob = A.robbed.length
        ? `<p><b>Should have made the playoffs</b> (top ${A.nPlayoff} by all-play): ${A.robbed.map(name).join(', ')}.<br><b>Lucky to be in:</b> ${A.lucky.map(name).join(', ')}.</p>`
        : '<p>Everyone who deserved a playoff spot (by all-play record) got one.</p>';
      return `<div class="grid">
        <div class="panel"><h3>Highest scores</h3>${top(A.topScores, 5, tw)}</div>
        <div class="panel"><h3>Lowest scores</h3>${top(A.lowScores, 5, tw)}</div>
        <div class="panel"><h3>Biggest blowouts</h3>${top(A.blowouts, 5, (g) => `${gm(g)}<br><span class="muted small">margin ${f2(g.margin)}</span>`)}</div>
        <div class="panel"><h3>Closest games</h3>${top(A.closest, 5, (g) => `${gm(g)}<br><span class="muted small">margin ${f2(g.margin)}</span>`)}</div>
        <div class="panel"><h3>Most weekly high scores</h3>${top([...A.ids].sort((a, b) => A.weeklyHigh[b] - A.weeklyHigh[a]), 4, (id) => `${name(id)}<span class="v">${A.weeklyHigh[id]}×</span>`)}
          <h3 style="margin-top:14px">Most weekly lowest scores</h3>${top([...A.ids].sort((a, b) => A.weeklyLow[b] - A.weeklyLow[a]), 4, (id) => `${name(id)}<span class="v">${A.weeklyLow[id]}×</span>`)}</div>
        <div class="panel"><h3>Longest streaks</h3>
          <b>Win streak</b>${top(maxStreak('win'), 3, (id) => `${name(id)}<span class="v">${A.streaks[id].win}</span>`)}
          <b>Losing streak</b>${top(maxStreak('loss'), 3, (id) => `${name(id)}<span class="v">${A.streaks[id].loss}</span>`)}</div>
        <div class="panel"><h3>Most consistent</h3>${top(cons, 3, (id) => `${name(id)}<span class="v">σ ${f1(A.profile[id].sd)}</span>`)}
          <h3 style="margin-top:14px">Boom or bust</h3>${top([...cons].reverse(), 3, (id) => `${name(id)}<span class="v">σ ${f1(A.profile[id].sd)}</span>`)}</div>
        <div class="panel"><h3>Ceiling / floor</h3>${top(byP('avg'), 12, (id) => `${name(id)}<span class="v">avg ${f1(A.profile[id].avg)} · ${f1(A.profile[id].min)}–${f1(A.profile[id].max)}</span>`)}</div>
        <div class="panel"><h3>Playoff snub check</h3>${rob}</div>
      </div>
      <div class="panel scroll" style="margin-top:16px"><h3>Luck: actual wins vs expected wins</h3>
        <p class="muted small" style="margin-top:0">Expected wins = all-play win % × games. Positive = benefited from schedule.</p>
        <table><thead><tr><th class="l">Team</th><th>Wins</th><th>Expected</th><th>Luck</th></tr></thead><tbody>${luckRows}</tbody></table></div>
      <div class="panel scroll"><h3>Weekly scores heatmap</h3><table class="heat"><thead><tr><th class="l"></th>${wkHead}<th>Avg</th></tr></thead><tbody>${heatRows}</tbody></table></div>`;
    },
  };

  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);

  // ---------- wiring
  function render() {
    $('#tabs').innerHTML = tabs.filter(([k]) => (k !== 'lineups' || A.lineups) && (k !== 'history' || H.length)).map(([k, l]) => `<button data-tab="${k}" class="${k === state.tab ? 'on' : ''}">${l}</button>`).join('');
    $('#view').innerHTML = views[state.tab]();
    $('#title').textContent = data.name || 'Season Recap';
    $('#subtitle').textContent = `${data.season || ''} · ${A.teams.length} teams · ${A.weeks.length} regular season weeks`;
  }

  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { state.tab = tab.dataset.tab; location.hash = state.tab; render(); return; }
    const hy = e.target.closest('[data-hy]');
    if (hy) { state.histYear = +hy.dataset.hy; render(); $('#hist-detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const lc = e.target.closest('[data-lt]');
    if (lc) { state.luTeam = +lc.dataset.lt; state.luWeek = +lc.dataset.lw; render(); $('#lu-detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const hs = e.target.closest('th[data-hs]');
    if (hs) {
      const [g, k] = hs.dataset.hs.split(':'), cur = state.hsort[g];
      state.hsort[g] = { key: k, dir: cur && cur.key === k ? -cur.dir : (k === 'name' || k === 'team' || k === 'final' || k === 'reg' ? 1 : -1) };
      render(); return;
    }
    const so = e.target.closest('th[data-sort]');
    if (so) {
      const k = so.dataset.sort, cur = state.sort;
      state.sort = { key: k, dir: cur.key === k ? -cur.dir : (k === 'team' ? 1 : -1) };
      render(); return;
    }
    const h = e.target.closest('td.cell[data-a]');
    if (h) { state.h2hA = +h.dataset.a; state.h2hB = +h.dataset.b; render(); $('#h2h-detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const s = e.target.closest('td.cell[data-s]');
    if (s) { state.swapScore = +s.dataset.s; state.swapSched = +s.dataset.c; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'swapScore') { state.swapScore = +e.target.value; render(); }
    if (e.target.id === 'swapSched') { state.swapSched = +e.target.value; render(); }
  });

  function showError(text) { const m = $('#msg'); m.textContent = text; m.hidden = !text; }

  function setData(raw) {
    const d = window.normalizeData(raw);
    const a = window.Stats.analyze(d);
    data = d; A = a;
    state.swapScore = state.swapSched = a.table[0].id;
    state.h2hA = state.h2hB = null;
    H = [];
    const hist = window.LEAGUE_HISTORY || {};
    Object.keys(hist).forEach((y) => {
      try {
        const hd = window.normalizeData(hist[y]); hd.season = hd.season || +y;
        const ha = window.Stats.analyze(hd);
        if (ha.champion != null) H.push({ season: +hd.season, A: ha });
      } catch (err) { console.warn('Skipping history season ' + y + ': ' + err.message); }
    });
    if (a.champion != null && !H.some((x) => x.season === +d.season)) H.push({ season: +d.season, A: a });
    H.sort((x, y) => y.season - x.season);
    showError('');
  }

  function init() {
    try { setData(window.LEAGUE_DATA); } catch (err) { showError('Could not load data/league.js: ' + err.message); return; }
    const h = location.hash.slice(1);
    if (views[h]) state.tab = h;
    render();
  }
  init();
})();
