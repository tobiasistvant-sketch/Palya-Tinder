const cards = [
  ['Pék', 'A kenyér mestere.png'],
  ['Autószerelő', 'Autószerelő a műhelyben.png'],
  ['Fazekas', 'Fazekas a korongnál.png'],
  ['Felszolgáló', 'Felszolgáló egy erdélyi bisztróban.png'],
  ['Kertész', 'Kertész palántázik a növényházban.png'],
  ['Orvos', 'Orvos vizsgálja idős betegét.png'],
  ['Szakács', 'Szakács.png'],
  ['Villanyszerelő', 'Villanyszerelő a műhelyben.png'],
  ['Építész', 'Építész a tervezőasztalnál.png'],
  ['Építész', 'Építész faépület-maketten dolgozik.png'],
  ['Építőmérnök', 'Építőmérnök hídépítés közben.png'],
];

const storageKey = 'palya-tinder.cover-deck.v1';
const cardIds = cards.map((_, index) => index);

function occupation(id) {
  return cards[id]?.[0];
}

function shuffledOrder(previous) {
  const order = [...cardIds];
  // Reshuffle if matching occupations would meet within or between rounds.
  do {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (order.some((id, i) => occupation(id) === occupation(i ? order[i - 1] : previous)));
  return order;
}

function restoreDeck() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.order) && saved.order.length === cards.length &&
        new Set(saved.order).size === cards.length && cardIds.every(id => saved.order.includes(id)) &&
        Number.isInteger(saved.position) && saved.position >= 0 && saved.position < cards.length) {
      return saved;
    }
  } catch {
    // The deck also works in memory when storage is unavailable.
  }
  return null;
}

let deck = restoreDeck() ?? {order: shuffledOrder(), position: -1};
const layers = [...document.querySelectorAll('.cover-deck img')];

function advanceCover() {
  if (deck.position === cards.length - 1) {
    deck = {order: shuffledOrder(deck.order[deck.position]), position: -1};
  }
  deck.position++;
  try {
    localStorage.setItem(storageKey, JSON.stringify(deck));
  } catch {
    // Keep the current round in memory.
  }

  const [name, file] = cards[deck.order[deck.position]];
  layers[0].alt = name;
  layers[0].src = './' + file;

  // Show two genuine backing cards, including when the cover closes a round.
  layers.slice(1).forEach((image, offset) => {
    const position = (deck.position + offset + 1) % cards.length;
    image.src = './' + cards[deck.order[position]][1];
  });
}

advanceCover();
document.getElementById('again').addEventListener('click', () => {
  // Another open tab may already have advanced the deck.
  deck = restoreDeck() ?? deck;
  advanceCover();
});
