import {firstRound, playRounds} from './game.mjs';

const el = id => document.getElementById(id);
function text(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

const firstTitle = 'Első kör – Munkahelyi helyzetek';
const secondTitle = 'Második kör – Pályairányok pontosítása';
const thirdTitle = 'Harmadik kör – Pályaválasztás';
const missingTask = 'Milyen feladatot választottál volna szívesen, ami most kimaradt a pakliból?';
const closingQuestion = 'Milyen pálya érdekel, amelyről ma kevés szó esett?';
const sceneImages = {
  'pt-036': 'Építőmérnök hídépítés közben.png',
  'pt-051': 'Autószerelő a műhelyben.png',
  'pt-109': 'Kertész palántázik a növényházban.png',
  'pt-121': 'A kenyér mestere.png',
  'pt-133': 'Szakács.png',
  'pt-135': 'Felszolgáló egy erdélyi bisztróban.png',
};

const active = el('active-card');
const under = el('under-card');
const buttons = [...el('choices').querySelectorAll('button')];
let catalog, jobs, teacherPaths, session, step, firstCount, cardCount, busy, gesture;

function start() {
  const ids = firstRound(catalog);
  firstCount = ids.length;
  cardCount = 0;
  busy = false;
  gesture = null;
  session = playRounds(jobs, ids);
  el('intro').hidden = el('result').hidden = true;
  el('play').hidden = false;
  render(session.next(), true);
}

function fillCard(node, ids, illustration = true) {
  node.replaceChildren();
  ids?.forEach((id, i) => {
    if (ids.length === 2) node.append(text('strong', i ? 'Második lehetőség' : 'Első lehetőség'));
    if (illustration && ids.length === 1 && sceneImages[id]) {
      const frame = document.createElement('span');
      frame.className = 'scene-illustration';
      const image = document.createElement('img');
      image.src = './' + sceneImages[id];
      image.alt = '';
      image.draggable = false;
      frame.append(image);
      node.append(frame);
    }
    node.append(text('p', jobs[id].scene));
  });
}

function render(result, focusHeading = false) {
  if (result.done) {
    showResults(result.value);
    return;
  }
  step = result.value;
  const {type, round, ids, next, nextPair} = step;
  const note = type === 'intro' || type === 'summary';
  if (!note) cardCount++;
  const title = type === 'summary' ? 'Mit választottál eddig?' : [firstTitle, secondTitle, thirdTitle][round - 1];
  el('phase').textContent = title;
  el('count').textContent = round === 1 ? cardCount + '. helyzet / ' + firstCount : '';
  el('prompt').textContent = {
    card: round === 1 ? 'Ezt a munkanapot bevállalnád?' : 'Olvasd el, mi lenne a dolgod. Ezt a munkanapot bevállalnád?',
    intro: 'Az eddigi válaszaid alapján válogattunk neked néhány új helyzetet. Olvasd el, mi lenne a dolgod. Ezt a munkanapot bevállalnád?',
    pair: 'Melyik feladatot tanulnád meg szívesebben? Gondolj arra is, melyiket végeznéd szívesen egy átlagos munkanapon.',
    confirm: 'Ezt a munkát hosszabb távon is el tudnád képzelni?',
    summary: '',
  }[type];

  el('table').hidden = el('choices').hidden = note;
  el('continue').hidden = !note;
  el('round-notes').hidden = type !== 'summary';
  if (type === 'summary') showSummary(step);
  if (!note) {
    fillCard(active, ids);
    fillCard(under, nextPair ?? (next ? [next] : undefined));
    under.hidden = false;
    const labels = type === 'pair' ? ['← Első lehetőség', 'Nem tudok dönteni', 'Második lehetőség →'] :
      ['← Kihagynám', '? Attól függ', 'Jöhet →'];
    buttons.forEach((button, i) => {
      button.textContent = labels[i];
      button.disabled = false;
    });
  }
  if (focusHeading || note) el('phase').focus();
}

function showSummary({summary, open}) {
  const notes = el('round-notes');
  notes.replaceChildren();
  if (!summary.length) notes.append(text('p', missingTask));
  const labels = {yes: 'Ezt is vállalnád.', no: 'Ezt kihagynád.', depends: 'Ez még nyitott kérdés.'};
  const items = document.createElement('ul');
  for (const {id, related} of summary) {
    const item = text('li', 'Ezt a feladatot vállalnád: „' + jobs[id].scene + '”');
    for (const entry of related) item.append(text('p', labels[entry.choice] + ' „' + jobs[entry.id].scene + '”'));
    items.append(item);
  }
  if (items.children.length) notes.append(items);
  if (open) notes.append(text('p', 'Az „Attól függ” válaszok nyitva maradtak.'));
}

function reasons(id, comparisons, answers) {
  const seen = comparisons.filter(comparison => comparison.pair.includes(id));
  const teacherChosen = id === 'pt-098' && answers.get('pt-099')?.choice === 'no' &&
    seen.some(({pair, winner}) => pair.includes('pt-103') && winner === id);
  const teacherTied = id === 'pt-098' && answers.get('pt-103')?.choice === 'no' &&
    seen.some(({pair, winner}) => pair.includes('pt-099') && winner === null);
  if (teacherChosen) return [teacherPaths.chosen];
  if (teacherTied) return [teacherPaths.tied];
  const description = candidate => '„' + jobs[candidate].scene + '”';
  return [
    (answers.get(id).choice === 'depends' ? 'Később igent mondtál erre a feladatra: ' : 'Erre a feladatra igent mondtál: ') + description(id),
    ...seen.map(({pair, winner}) => {
      const other = pair.find(candidate => candidate !== id);
      return winner === id ? 'Ezt választottad, amikor ezzel a feladattal vetetted össze: ' + description(other) :
        winner ? 'A kettő közül végül ezt a másik feladatot választottad: ' + description(other) :
        'Amikor ezzel a feladattal vetetted össze, mindkettőt nyitva hagytad: ' + description(other);
    }),
  ];
}

function showResults({recommendations, comparisons, answers}) {
  const reveal = el('reveal');
  const selected = new Set();
  reveal.replaceChildren();
  el('resultTitle').textContent = recommendations.length ? 'A pályák, amelyek szóba jöhetnek' : closingQuestion;
  el('reflection').hidden = true;
  el('reflection-note').value = '';
  el('result-status').textContent = '';
  el('think').hidden = false;
  for (const id of recommendations) {
    const {name, recommendation} = jobs[id];
    const card = document.createElement('article');
    card.append(text('h2', name), text('h3', 'Miért került ez eléd?'));
    card.append(...reasons(id, comparisons, answers).map(line => text('p', line)));
    for (const [heading, content] of Object.entries(recommendation)) {
      card.append(text('h3', heading), text('p', content));
    }
    const choose = text('button', 'Ehhez keresnék képzést');
    choose.setAttribute('aria-label', 'Ehhez keresnék képzést – ' + name);
    choose.setAttribute('aria-pressed', 'false');
    choose.onclick = () => {
      if (selected.has(id)) selected.delete(id);
      else if (selected.size < 2) selected.add(id);
      else {
        el('result-status').textContent = 'Két pályát már megjelöltél. Ha másikat választanál, előbb vedd le az egyik jelölést.';
        return;
      }
      choose.setAttribute('aria-pressed', String(selected.has(id)));
      el('reflection').hidden = !selected.size;
      el('result-status').textContent = selected.size ?
        'Megjelölt pályák: ' + [...selected].map(key => jobs[key].name).join(', ') : 'Most nincs megjelölt pálya.';
    };
    card.append(choose);
    reveal.append(card);
  }
  el('think').onclick = () => {
    el('reflection').hidden = true;
    el('think').hidden = true;
    for (const button of reveal.querySelectorAll('button')) button.disabled = true;
    el('result-status').textContent = 'A játék véget ért. Később is visszatérhetsz ezekhez a kérdésekhez.';
    el('again').focus();
  };
  el('play').hidden = true;
  el('result').hidden = false;
  el('resultTitle').focus();
}

function moveCard(x) {
  active.style.transform = 'translateX(' + x + 'px) rotate(' + Math.max(-18, Math.min(18, x / 15)) + 'deg)';
}

async function submit(choice, direction = 0) {
  if (busy) return;
  busy = true;
  buttons.forEach(button => { button.disabled = true; });
  const result = session.next(choice);
  if (direction) {
    if (!result.done && result.value.ids) fillCard(under, result.value.ids);
    else fillCard(under);
    const animation = active.animate(
      [{transform: active.style.transform || 'none'}, {transform: 'translateX(' + direction * (active.offsetWidth + 32) + 'px) rotate(' + direction * 16 + 'deg)'}],
      {duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 185, easing: 'ease-in', fill: 'forwards'},
    );
    await animation.finished;
    animation.cancel();
  }
  active.style.transform = '';
  busy = false;
  render(result, !result.done && step.round !== result.value.round);
  if (!result.done && result.value.ids && document.activeElement === document.body && !direction) {
    buttons.find(button => button.dataset.choice === choice)?.focus();
  }
}

function endGesture(event, cancelled = false) {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  gesture = null;
  if (!cancelled && Math.abs(dx) >= Math.min(85, active.offsetWidth * .25) && Math.abs(dx) > Math.abs(dy)) {
    submit(dx < 0 ? 'no' : 'yes', Math.sign(dx));
  } else {
    active.animate([{transform: active.style.transform || 'none'}, {transform: 'none'}],
      {duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160, easing: 'ease-out'});
    active.style.transform = '';
  }
}

active.addEventListener('pointerdown', event => {
  if (busy || gesture || !event.isPrimary || event.button !== 0) return;
  active.getAnimations().forEach(animation => animation.cancel());
  gesture = {id: event.pointerId, x: event.clientX, y: event.clientY};
  active.setPointerCapture(event.pointerId);
});
active.addEventListener('pointermove', event => {
  if (gesture?.id === event.pointerId) moveCard(event.clientX - gesture.x);
});
active.addEventListener('pointerup', event => endGesture(event));
active.addEventListener('pointercancel', event => endGesture(event, true));
active.addEventListener('lostpointercapture', event => endGesture(event, true));

for (const button of buttons) button.onclick = () => {
  if (!gesture) submit(button.dataset.choice);
};
el('continue').onclick = () => render(session.next(), true);
el('start').onclick = start;
el('again').onclick = () => {
  el('result').hidden = true;
  el('intro').hidden = false;
  el('start').focus();
};

try {
  const load = async file => {
    const response = await fetch('./' + file);
    if (!response.ok) throw Error('A fájl nem tölthető be: ' + file);
    return response.json();
  };
  const [base, reviewed] = await Promise.all([load('occupations.hu-RO.json'), load('reviewed.hu.json')]);
  catalog = base;
  jobs = Object.fromEntries(base.occupations.map(job => [job.id, {...job, ...reviewed.jobs[job.id]}]));
  teacherPaths = reviewed.teacherPaths;
  el('status').textContent = '';
  el('start').disabled = false;
} catch {
  el('status').textContent = 'A játékfájlok betöltése sikertelen. Frissítsd az oldalt, és próbáld újra.';
}
