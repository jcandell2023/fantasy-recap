// Pure stats engine. analyze(data) -> everything the UI needs. Works in browser and Node.
(function (root) {
  const res = (a, b) => (a > b ? 'W' : a < b ? 'L' : 'T');
  const rec = () => ({ w: 0, l: 0, t: 0 });
  const add = (r, x) => { r[x.toLowerCase()]++; return r; };
  const pct = (r) => { const g = r.w + r.l + r.t; return g ? (r.w + r.t / 2) / g : 0; };
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
  const stdev = (xs) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
  const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b), n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  };

  // ---- lineup analysis. Slot ids: 20 = bench, 21 = IR; every other slot with a count > 0 is a starting slot.
  const BENCH = 20, IR = 21;
  const eligible = (p, slot) => (p.e || []).includes(slot);
  function startingSlots(counts) {
    const out = [];
    Object.keys(counts).forEach((k) => { if (+k !== BENCH && +k !== IR) for (let i = 0; i < counts[k]; i++) out.push(+k); });
    return out;
  }
  // Best possible total: fill the most restrictive slots first, taking the highest scorer each time.
  function optimalLineup(players, slots) {
    const pool = players.filter((p) => p.s !== IR);
    const order = [...slots].sort((a, b) => pool.filter((p) => eligible(p, a)).length - pool.filter((p) => eligible(p, b)).length);
    const used = new Set(); let total = 0; const picks = [];
    order.forEach((slot) => {
      let best = -1;
      pool.forEach((p, i) => { if (!used.has(i) && eligible(p, slot) && (best < 0 || p.p > pool[best].p)) best = i; });
      if (best >= 0) { used.add(best); total += pool[best].p; picks.push({ slot, player: pool[best] }); }
    });
    picks.sort((a, b) => slots.indexOf(a.slot) - slots.indexOf(b.slot));
    return { total, picks };
  }
  // Biggest single start/sit mistake: a benched player who out-scored a starter he could have replaced.
  function worstSwap(players) {
    let w = null;
    players.filter((p) => p.s !== BENCH && p.s !== IR).forEach((st) => {
      players.filter((p) => p.s === BENCH && eligible(p, st.s)).forEach((b) => {
        const gain = b.p - st.p;
        if (gain > 0 && (!w || gain > w.gain)) w = { started: st.n, startedPts: st.p, benched: b.n, benchedPts: b.p, gain };
      });
    });
    return w;
  }

  function analyze(data) {
    const teams = data.teams;
    const ids = teams.map((t) => t.id);
    const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
    const reg = data.matchups.filter((m) => m.type === 'regular');
    const weeks = [...new Set(reg.map((m) => m.week))].sort((a, b) => a - b);

    // score[team][week], opp[team][week]
    const score = {}, opp = {};
    ids.forEach((id) => { score[id] = {}; opp[id] = {}; });
    reg.forEach((m) => {
      score[m.home][m.week] = m.homeScore; score[m.away][m.week] = m.awayScore;
      opp[m.home][m.week] = m.away; opp[m.away][m.week] = m.home;
    });

    // ---- actual standings
    const standings = {};
    ids.forEach((id) => { standings[id] = { id, ...rec(), pf: 0, pa: 0 }; });
    reg.forEach((m) => {
      const h = standings[m.home], a = standings[m.away];
      h.pf += m.homeScore; h.pa += m.awayScore; a.pf += m.awayScore; a.pa += m.homeScore;
      add(h, res(m.homeScore, m.awayScore)); add(a, res(m.awayScore, m.homeScore));
    });
    const table = Object.values(standings).sort((x, y) => pct(y) - pct(x) || y.pf - x.pf);
    table.forEach((r, i) => { r.rank = i + 1; r.seed = byId[r.id].seed || r.rank; });

    // ---- playoffs
    const winners = data.matchups.filter((m) => m.type === 'winners');
    const roundWeeks = [...new Set(winners.map((m) => m.week))].sort((a, b) => a - b);
    const rounds = roundWeeks.map((w) => winners.filter((m) => m.week === w));
    const playoffTeams = new Set();
    winners.forEach((m) => { playoffTeams.add(m.home); playoffTeams.add(m.away); });
    const winnerOf = (m) => (m.homeScore >= m.awayScore ? m.home : m.away);
    const loserOf = (m) => (m.homeScore >= m.awayScore ? m.away : m.home);
    let champion = null, runnerUp = null;
    const last = rounds[rounds.length - 1];
    if (last && last.length === 1) { champion = winnerOf(last[0]); runnerUp = loserOf(last[0]); }

    // ---- head to head (all-play)
    const h2h = {}; // h2h[a][b] = {w,l,t,games}
    ids.forEach((a) => {
      h2h[a] = {};
      ids.forEach((b) => {
        if (a === b) return;
        const r = { ...rec(), games: [] };
        weeks.forEach((wk) => {
          const x = score[a][wk], y = score[b][wk];
          if (x == null || y == null) return;
          const o = res(x, y); add(r, o); r.games.push({ week: wk, a: x, b: y, res: o });
        });
        h2h[a][b] = r;
      });
    });
    const allPlay = {};
    ids.forEach((a) => {
      const r = rec();
      ids.forEach((b) => { if (a !== b) { r.w += h2h[a][b].w; r.l += h2h[a][b].l; r.t += h2h[a][b].t; } });
      allPlay[a] = r;
    });

    // ---- median scoring
    const weekMedian = {};
    weeks.forEach((wk) => { weekMedian[wk] = median(ids.map((id) => score[id][wk]).filter((x) => x != null)); });
    const medianRec = {};
    ids.forEach((id) => {
      const r = { ...rec(), games: [] };
      weeks.forEach((wk) => {
        const s = score[id][wk]; if (s == null) return;
        const o = res(s, weekMedian[wk]); add(r, o); r.games.push({ week: wk, pts: s, median: weekMedian[wk], res: o });
      });
      medianRec[id] = r;
    });

    // ---- schedule swap: scoreId's points against schedId's opponents
    function swap(scoreId, schedId) {
      const r = { ...rec(), games: [] };
      weeks.forEach((wk) => {
        const pts = score[scoreId][wk]; let o = opp[schedId][wk];
        if (pts == null || o == null) return;
        if (o === scoreId) o = schedId; // schedule owner would have faced you; use their own score instead
        const op = score[o][wk]; if (op == null) return;
        const x = res(pts, op); add(r, x); r.games.push({ week: wk, pts, opp: o, oppPts: op, res: x });
      });
      return r;
    }
    const swapMatrix = {};
    ids.forEach((a) => { swapMatrix[a] = {}; ids.forEach((b) => { swapMatrix[a][b] = swap(a, b); }); });

    // ---- extras
    const teamWeeks = [];
    ids.forEach((id) => weeks.forEach((wk) => { if (score[id][wk] != null) teamWeeks.push({ id, week: wk, pts: score[id][wk] }); }));
    const topScores = [...teamWeeks].sort((a, b) => b.pts - a.pts);
    const lowScores = [...teamWeeks].sort((a, b) => a.pts - b.pts);
    const games = reg.map((m) => {
      const w = m.homeScore >= m.awayScore;
      return { week: m.week, winner: w ? m.home : m.away, loser: w ? m.away : m.home,
        winPts: w ? m.homeScore : m.awayScore, losePts: w ? m.awayScore : m.homeScore,
        margin: Math.abs(m.homeScore - m.awayScore) };
    });
    const blowouts = [...games].sort((a, b) => b.margin - a.margin);
    const closest = [...games].sort((a, b) => a.margin - b.margin);

    const weeklyHigh = {}, weeklyLow = {};
    ids.forEach((id) => { weeklyHigh[id] = 0; weeklyLow[id] = 0; });
    weeks.forEach((wk) => {
      const row = ids.filter((id) => score[id][wk] != null);
      const hi = Math.max(...row.map((id) => score[id][wk])), lo = Math.min(...row.map((id) => score[id][wk]));
      row.forEach((id) => { if (score[id][wk] === hi) weeklyHigh[id]++; if (score[id][wk] === lo) weeklyLow[id]++; });
    });

    const streaks = {};
    ids.forEach((id) => {
      let w = 0, l = 0, bw = 0, bl = 0;
      weeks.forEach((wk) => {
        const o = opp[id][wk]; if (o == null) return;
        const r = res(score[id][wk], score[o][wk]);
        if (r === 'W') { w++; l = 0; } else if (r === 'L') { l++; w = 0; } else { w = 0; l = 0; }
        bw = Math.max(bw, w); bl = Math.max(bl, l);
      });
      streaks[id] = { win: bw, loss: bl };
    });

    const profile = {};
    ids.forEach((id) => {
      const xs = weeks.map((wk) => score[id][wk]).filter((x) => x != null);
      const games_ = xs.length;
      const exp = pct(allPlay[id]) * games_;
      profile[id] = {
        avg: mean(xs), sd: stdev(xs), max: Math.max(...xs), min: Math.min(...xs),
        expectedWins: exp, luck: standings[id].w + standings[id].t / 2 - exp,
        medianWins: medianRec[id].w + medianRec[id].t / 2,
      };
    });

    // ---- lineup efficiency (only when lineup data is present)
    let lineups = null;
    if (data.lineups && data.lineups.length && data.slotCounts) {
      const slots = startingSlots(data.slotCounts);
      const rows = [];
      data.lineups.forEach((l) => {
        if (!weeks.includes(l.week) || !byId[l.t]) return;
        const actual = l.players.filter((p) => p.s !== BENCH && p.s !== IR).reduce((s, p) => s + p.p, 0);
        const best = optimalLineup(l.players, slots);
        const optimal = Math.max(actual, best.total);
        const o = opp[l.t][l.week], oppScore = o != null ? score[o][l.week] : null;
        rows.push({ id: l.t, week: l.week, actual, optimal, players: l.players, picks: best.picks, opp: o, oppScore, eff: optimal ? actual / optimal : 1, swap: worstSwap(l.players),
          // lost a game that the best possible lineup would have won
          winLost: oppScore != null && score[l.t][l.week] < oppScore && optimal > oppScore });
      });
      const byTeam = {};
      ids.forEach((id) => {
        const r = rows.filter((x) => x.id === id);
        const actual = r.reduce((s, x) => s + x.actual, 0), optimal = r.reduce((s, x) => s + x.optimal, 0);
        byTeam[id] = { actual, optimal, left: optimal - actual, eff: optimal ? actual / optimal : 0, winsLost: r.filter((x) => x.winLost).length,
          weeks: Object.fromEntries(r.map((x) => [x.week, x])) };
      });
      lineups = { rows, byTeam, worstSwaps: rows.filter((x) => x.swap).sort((a, b) => b.swap.gain - a.swap.gain) };
    }

    // who "should" have made the playoffs by all-play record
    const nPlayoff = playoffTeams.size;
    const byAllPlay = [...ids].sort((a, b) => pct(allPlay[b]) - pct(allPlay[a]) || standings[b].pf - standings[a].pf);
    const shouldBe = new Set(byAllPlay.slice(0, nPlayoff));
    const robbed = nPlayoff ? ids.filter((id) => shouldBe.has(id) && !playoffTeams.has(id)) : [];
    const lucky = nPlayoff ? ids.filter((id) => !shouldBe.has(id) && playoffTeams.has(id)) : [];

    return { teams, ids, byId, weeks, score, opp, table, standings, rounds, playoffTeams, champion, runnerUp,
      winnerOf, loserOf, h2h, allPlay, weekMedian, medianRec, swap, swapMatrix, topScores, lowScores,
      blowouts, closest, weeklyHigh, weeklyLow, streaks, profile, lineups, byAllPlay, robbed, lucky, nPlayoff,
      pct, hasConsolation: data.matchups.some((m) => m.type !== 'regular' && m.type !== 'winners') };
  }

  const api = { analyze, pct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stats = api;
})(typeof window !== 'undefined' ? window : globalThis);
