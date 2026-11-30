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

// One original card per sector, using the reviewed wording for the same pt ID.
export function firstRound(catalog, random = Math.random) {
  const sectors = Map.groupBy(catalog.occupations, job => job.sector);
  const selected = [...sectors.values()];
  for (let i = selected.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [selected[i], selected[j]] = [selected[j], selected[i]];
  }
  // Reserve two unseen sectors for the second round's all-no fallback.
  return selected.slice(0, -2).map(jobs => jobs[Math.floor(random() * jobs.length)].id);
}

export function* playRounds(jobs, initial, random = Math.random) {
  const answers = new Map();
  const accepted = [];
  const routes = new Map();
  const comparisons = [];
  const sectorCount = id => [...answers.keys()].filter(other => jobs[other].sector === jobs[id].sector).length;
  const connected = (a, b) => Object.values(jobs[a].routes).includes(b) || Object.values(jobs[b].routes).includes(a);

  function* ask(id, round, next) {
    if (!answers.has(id)) {
      const choice = yield {type: 'card', round, ids: [id], next};
      answers.set(id, {choice, round});
      if (choice === 'yes') accepted.push(id);
    }
    return answers.get(id).choice;
  }

  for (const [index, id] of initial.entries()) {
    yield* ask(id, 1, initial[index + 1]);
  }

  const anchors = [];
  for (let i = 0; i < 2; i++) {
    const remaining = initial.filter(id => !anchors.includes(id) && answers.get(id).choice !== 'no');
    if (!remaining.length) break;
    const preferred = remaining.some(id => answers.get(id).choice === 'yes') ? 'yes' : 'depends';
    const eligible = remaining.filter(id => answers.get(id).choice === preferred);
    const diverse = eligible.filter(id => anchors.every(other => jobs[other].sector !== jobs[id].sector));
    const pool = diverse.length ? diverse : eligible;
    const rare = Math.min(...pool.map(sectorCount));
    const tied = pool.filter(id => sectorCount(id) === rare);
    anchors.push(tied[Math.floor(random() * tied.length)]);
  }

  yield {type: 'intro', round: 2};
  if (!anchors.length) {
    const initialSectors = new Set(initial.map(id => jobs[id].sector));
    const pool = Object.keys(jobs).filter(id => !answers.has(id));
    const second = [];
    while (second.length < 2) {
      const possible = pool.filter(id => second.every(other => jobs[other].sector !== jobs[id].sector));
      if (!possible.length) break;
      const newSector = possible.filter(id => !initialSectors.has(jobs[id].sector));
      const candidates = newSector.length ? newSector : possible;
      const rare = Math.min(...candidates.map(sectorCount));
      const tied = candidates.filter(id => sectorCount(id) === rare);
      second.push(tied[Math.floor(random() * tied.length)]);
    }
    for (const [index, id] of second.entries()) yield* ask(id, 2, second[index + 1]);
  }

  const orderFor = id => {
    const {A, B} = jobs[id].routes;
    return answers.get(id).choice === 'yes' ? [A, B] : [B, A];
  };
  const continuations = [];
  for (const [anchorIndex, id] of anchors.entries()) {
    const targets = orderFor(id);
    routes.set(id, targets);
    for (const [index, target] of targets.entries()) {
      const upcoming = [...targets.slice(index + 1), ...anchors.slice(anchorIndex + 1).flatMap(orderFor)];
      yield* ask(target, 2, upcoming.find(next => next !== target && !answers.has(next)));
    }
    const yes = targets.filter(target => answers.get(target).choice === 'yes');
    if (yes.length) {
      continuations.push(yes);
    } else {
      const open = targets.find(target => answers.get(target).choice === 'depends');
      if (open) continuations.push([open]);
    }
  }

  const extraTargets = id => answers.get(id).choice === 'yes' ? orderFor(id) : [jobs[id].routes.B];
  for (const options of continuations) {
    const source = options.sort((a, b) => sectorCount(a) - sectorCount(b))
      .find(id => !routes.has(id) && extraTargets(id).some(target => !answers.has(target)));
    if (!source) continue;
    const target = extraTargets(source).find(id => !answers.has(id));
    routes.set(source, [target]);
    yield* ask(target, 2);
  }

  const relatedYes = id => routes.get(id)?.filter(other => answers.get(other)?.choice === 'yes') ?? [];
  const reinforced = id => Object.values(jobs[id].routes)
    .some(other => answers.get(other)?.round === 2 && answers.get(other).choice === 'yes');
  const diverseFirst = (ids, limit) => {
    const sectors = new Set();
    const first = ids.filter(id => {
      if (sectors.has(jobs[id].sector)) return false;
      sectors.add(jobs[id].sector);
      return true;
    });
    return [...first, ...ids.filter(id => !first.includes(id))].slice(0, limit);
  };
  const summaryRank = [...accepted].sort((a, b) => Number(relatedYes(b).length > 0) - Number(relatedYes(a).length > 0));
  const summary = diverseFirst(summaryRank, 3).map(id => ({
    id, related: (routes.get(id) ?? []).map(other => ({id: other, choice: answers.get(other).choice}))
  }));
  yield {type: 'summary', summary, open: [...answers.values()].some(answer => answer.choice === 'depends')};

  if (accepted.length < 2) {
    const conditional = [...answers].find(([id, answer]) => answer.choice === 'depends' &&
      (accepted.some(other => connected(id, other)) ||
        (!accepted.length && [...routes].some(([source, targets]) => source === id || targets.includes(id)))));
    if (conditional) {
      const [id] = conditional;
      const choice = yield {type: 'confirm', round: 3, ids: [id]};
      if (choice === 'yes') accepted.push(id);
    }
  }

  const ranked = [...accepted].sort((a, b) => Number(reinforced(b)) - Number(reinforced(a)));
  const finalists = diverseFirst(ranked, 4);
  const pairStrength = (a, b) => {
    if (routes.get(a)?.includes(b) || routes.get(b)?.includes(a)) return 3;
    if (connected(a, b)) return 2;
    return Number(jobs[a].activity === jobs[b].activity);
  };
  function* compare(pair, nextPair) {
    const choice = yield {type: 'pair', round: 3, ids: pair, nextPair};
    const winner = choice === 'depends' ? null : pair[choice === 'no' ? 0 : 1];
    comparisons.push({pair, winner});
    return winner;
  }

  let firstChoice;
  if (finalists.length === 2) {
    firstChoice = yield* compare(finalists);
  } else if (finalists.length > 2) {
    const pairs = finalists.flatMap((id, i) => finalists.slice(i + 1).map(other => [id, other]));
    const pair = pairs.sort((a, b) => pairStrength(...b) - pairStrength(...a))[0];
    const remaining = finalists.filter(id => !pair.includes(id));
    const winner = yield* compare(pair, remaining.length === 2 ? remaining : undefined);
    if (remaining.length === 1) {
      const earlier = accepted.find(id => pair.includes(id));
      firstChoice = yield* compare([winner ?? earlier, remaining[0]]) ?? winner;
    } else {
      const other = yield* compare(remaining);
      firstChoice = winner && other ? yield* compare([winner, other]) : null;
    }
  }

  const ordered = finalists.slice().sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
  if (firstChoice) ordered.unshift(...ordered.splice(ordered.indexOf(firstChoice), 1));
  const recommendations = ordered.slice(0, 3);
  const fourth = ordered[3];
  if (fourth && recommendations.every(id => jobs[id].sector !== jobs[fourth].sector)) {
    recommendations.push(fourth);
  }
  return {recommendations, comparisons, answers};
}
