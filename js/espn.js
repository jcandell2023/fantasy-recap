// Converts a raw ESPN fantasy API response into the simple format the site uses.
// Works in the browser (window.normalizeData) and in Node (require).
(function (root) {
  const TIER = {
    NONE: 'regular',
    WINNERS_BRACKET: 'winners',
    WINNERS_CONSOLATION_LADDER: 'consolation',
    LOSERS_CONSOLATION_LADDER: 'losers',
  };

  function isEspnRaw(raw) {
    return raw && Array.isArray(raw.schedule) && Array.isArray(raw.teams) && !Array.isArray(raw.matchups);
  }

  // Optional root.LEAGUE_PEOPLE = { "Real Name": ["espnDisplayName", "otherAccount", ...] }
  const alias = {};
  Object.keys(root.LEAGUE_PEOPLE || {}).forEach((person) => {
    [].concat(root.LEAGUE_PEOPLE[person]).forEach((a) => { alias[String(a).toLowerCase()] = person; });
  });

  function fromEspn(raw) {
    const members = {};
    (raw.members || []).forEach((m) => {
      const disp = m.displayName || [m.firstName, m.lastName].filter(Boolean).join(' ');
      members[m.id] = alias[disp.toLowerCase()] || alias[String(m.id).toLowerCase()] || disp;
    });
    const teams = raw.teams.map((t) => ({
      id: t.id,
      name: t.name || [t.location, t.nickname].filter(Boolean).join(' ') || `Team ${t.id}`,
      owner: (t.owners && members[t.owners[0]]) || t.abbrev || '',
      abbrev: t.abbrev || String(t.id),
      seed: t.playoffSeed && t.playoffSeed > 0 ? t.playoffSeed : null,
      finalRank: t.rankCalculatedFinal > 0 ? t.rankCalculatedFinal : null,
    }));
    const matchups = [];
    raw.schedule.forEach((m) => {
      if (!m.home || !m.away) return; // bye
      if (m.winner === 'UNDECIDED') return; // not played yet
      matchups.push({
        week: m.matchupPeriodId,
        type: TIER[m.playoffTierType] || 'regular',
        home: m.home.teamId,
        away: m.away.teamId,
        homeScore: m.home.totalPoints,
        awayScore: m.away.totalPoints,
      });
    });
    return {
      name: (raw.settings && raw.settings.name) || 'Fantasy League',
      season: raw.seasonId || '',
      teams,
      matchups,
      lineups: raw.lineups || null,
      slotCounts: (raw.settings && raw.settings.rosterSettings && raw.settings.rosterSettings.lineupSlotCounts) || raw.slotCounts || null,
    };
  }

  function normalizeData(raw) {
    const d = isEspnRaw(raw) ? fromEspn(raw) : raw;
    if (!d || !Array.isArray(d.teams) || !Array.isArray(d.matchups)) {
      throw new Error('Unrecognized data: expected {teams, matchups} or a raw ESPN league response.');
    }
    return d;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { normalizeData, isEspnRaw };
  else root.normalizeData = normalizeData;
})(typeof window !== 'undefined' ? window : globalThis);
