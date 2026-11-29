/** Pálya-Tinder · ES module. Pass the parsed occupations.hu-RO.json object. */
export function createRound(catalog, random = Math.random) {
  function shuffled(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  const all = catalog.occupations;
  const sectors = [...new Set(all.map(job => job.sector))];
  if (sectors.length !== 18) throw Error('A menethez 18 terület kell.');
  const anchors = shuffled(all.filter(job => job.variant))
    .filter((job, i, list) => list.findIndex(x => x.sector === job.sector) === i)
    .slice(0, 6);
  if (anchors.length < 6) throw Error('Hiányzó körülménypárok.');
  const first = shuffled(sectors.map(sector =>
    anchors.find(job => job.sector === sector)
    ?? shuffled(all.filter(job => job.sector === sector))[0]));
  const used = new Set(first.map(job => job.id));
  const pairs = [];
  for (const activity of shuffled([...new Set(first.map(job => job.activity))])) {
    const pool = shuffled(all.filter(job => job.activity === activity && !used.has(job.id)));
    if (!pool.length) continue;
    const second = pool.find(job => job.sector !== pool[0].sector);
    if (!second) continue;
    pairs.push(pool[0], second);
    if (pairs.length === 12) break;
  }
  if (pairs.length !== 12) return null;
  const ordinary = [...first, ...pairs].map((job, i) => ({
    turn: i + 1, occupationId: job.id, phase: i < 18 ? 'discover' : 'compare',
    baseTurn: null, scene: job.scene, condition: job.condition ?? null
  }));
  return ordinary.concat(shuffled(anchors).map((job, i) => ({
    turn: 31 + i, occupationId: job.id, phase: 'change',
    baseTurn: first.findIndex(x => x.id === job.id) + 1,
    scene: job.scene, condition: job.variant.condition
  })));
}

export function newGame(catalog, random = Math.random) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const round = createRound(catalog, random);
    if (round) return round;
  }
  throw Error('A hat összevethető tevékenységpár nem állítható össze.');
}

// Only these fields belong on the card before the final reveal.
export function playerCard(turn) {
  return {turn: turn.turn, phase: turn.phase, baseTurn: turn.baseTurn,
    scene: turn.scene, condition: turn.condition};
}

// Latest decision per turn. A reasonKey is assigned/confirmed by the player,
// never inferred from free text. Changed conditions do not add independent evidence.
export function evidence(catalog, round, decisions) {
  const jobs = new Map(catalog.occupations.map(job => [job.id, job]));
  const latest = new Map(decisions.map(answer => [answer.turn, answer]));
  const groups = new Map();
  for (const card of round) {
    const answer = latest.get(card.turn);
    if (card.phase === 'change' || !answer?.reasonKey?.trim() ||
        !Object.hasOwn(catalog.choices, answer.choice)) continue;
    const activity = jobs.get(card.occupationId).activity;
    const key = JSON.stringify([activity, answer.choice, answer.reasonKey.trim()]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(card.turn);
  }
  return [...groups].filter(([, turns]) => turns.length >= 3).map(([key, turns]) => {
    const [activity, choice, reasonKey] = JSON.parse(key);
    return {activity, choice, reasonKey, turns, confirmationRequired: true};
  });
}
