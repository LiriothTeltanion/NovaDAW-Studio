// How strict to be with a language model's word frequencies. Every model has its own habits: a bigger one finds a
// perfectly good line less likely than a small one does. So each model reads these sentences once, half of them plain
// and half absurd, all written for this, and the limits come out of its own figures.
const LINES = {
  es: {
    intro: 'Un verso de una canción en español:',
    plain: ['La llave ya no entra en la cerradura', 'Guardé tu taza detrás de los platos', 'Mi madre tiende la ropa cantando', 'El autobús se fue sin esperarme', 'Dejaste la radio puesta toda la noche', 'Te escribo desde el último asiento', 'Se me quedó tu número en la mano', 'Abuela contaba las monedas dos veces', 'Hay arena todavía en mis zapatos', 'Nadie contesta al timbre del tercero', 'Me corté el pelo para no parecerme', 'Los vecinos discuten y nosotros bailamos'],
    absurd: ['Solo un brillo tan tela', 'El aire en la diaria vacía', 'La foto despegada que ya no me subraya', 'Mi barrio se fue al van', 'Camino de un verde que nunca silla', 'Tu voz me zapato la mañana de pan', 'La ventana cocina un ayer sin martes', 'Llueve de los que tan mesa contigo', 'El reloj me abre un color de quieto', 'Bebo la puerta que no se le lunes', 'Tus manos de un casi se van con mantel', 'Corre el calor que me duele de pared'],
  },
  en: {
    intro: 'A line from a song in English:',
    plain: ["The key won't turn in the lock anymore", 'I hid your cup behind the dinner plates', 'My mother sings while she hangs up the clothes', 'The bus pulled out before I reached the stop', 'You left the radio on all night long', "I'm writing from the last seat on the train", 'Your number washed away inside my hand', 'Grandma would count her pennies twice', 'I still have sand in both my shoes', 'Nobody answers on the second floor', 'I cut my hair so I would look less like you', 'The neighbors fight and we just dance'],
    absurd: ['Only a shine so very cloth', 'The air inside the daily, empty of', 'A peeled off picture underlines me none', 'My street has gone into the van away', 'I walk a green that never chair', 'Your voice has shoed the morning into bread', 'The window cooks a Tuesday out of was', 'It rains of those who table with you so', 'The clock is opening a quiet color me', 'I drink the door that does not Monday him', 'Your hands of almost leave with tablecloth', 'The heat runs down and hurts me of a wall'],
  },
  he: {
    intro: 'שורה משיר בעברית:',
    plain: ['המפתח כבר לא נכנס למנעול', 'שמתי את הכוס שלך מאחורי הצלחות', 'אמא שלי תולה כביסה ושרה', 'האוטובוס נסע ולא חיכה לי', 'השארת את הרדיו דולק כל הלילה', 'אני כותב לך מהמושב האחרון', 'סבתא ספרה את המטבעות פעמיים', 'יש לי עדיין חול בנעליים', 'אף אחד לא עונה בקומה השלישית', 'הסתפרתי כדי לא להיות דומה לך', 'השכנים רבים ואנחנו רוקדים', 'הקפה התקרר על השולחן במטבח'],
    absurd: ['רק ברק כל כך בד', 'האוויר בתוך היומית ריקה של', 'התמונה המקולפת לא מדגישה אותי שלשום', 'השכונה שלי הלכה אל הוואן ירוק', 'אני הולך בירוק שאף פעם לא כיסא', 'הקול שלך נעל לי את הבוקר מלחם', 'החלון מבשל אתמול בלי יום שלישי', 'יורד גשם של מי ששולחן איתך', 'השעון פותח לי צבע של שקט את', 'אני שותה את הדלת שלא יום שני אותו', 'הידיים שלך של כמעט הולכות עם מפה', 'החום רץ וכואב לי מקיר'],
  },
};

const middle = (a) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };

/** Limits from two lists of figures. Null when the model does not tell plain sentences from absurd ones. */
export function limits(plain, absurd) {
  let wins = 0;
  for (const a of plain) for (const b of absurd) wins += a > b ? 1 : a === b ? 0.5 : 0;
  const sure = wins / (plain.length * absurd.length);
  if (sure < 0.75) return null;
  const all = [...plain, ...absurd].sort((a, b) => a - b);
  // The cut that leaves most sentences on their side; between equals, the lowest, to spare the good ones.
  let cut = { value: all[0], right: -1 };
  for (let i = 1; i < all.length; i++) {
    const at = (all[i - 1] + all[i]) / 2;
    const right = plain.filter((x) => x >= at).length + absurd.filter((x) => x < at).length;
    if (right > cut.right) cut = { value: at, right };
  }
  const high = middle(plain);
  const low = Math.min(middle(absurd), high - 1);
  return { high, low, odd: Math.min(cut.value, high - 0.5), sure: Math.round(sure * 100) / 100 };
}

/** Let the model read the sentences. `sense` is ask.sense. */
export async function learnScale(sense, lang, note = () => {}) {
  const { intro, plain, absurd } = LINES[lang];
  const read = async (list) => {
    const out = [];
    for (const l of list) { const s = await sense(l, [], intro); if (!s) return null; out.push(s.mean); note(); }
    return out;
  };
  const good = await read(plain);
  const bad = good && await read(absurd);
  return bad ? limits(good, bad) : null;
}
