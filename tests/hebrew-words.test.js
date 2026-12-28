// The Hebrew words a small model makes up are told apart from the real ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadHebrew, madeUp } from '../js/engine/hebrew-words.js';
import { measureLyric } from '../js/engine/lyric-measure.js';
import { worstLine, writeSong } from '../js/engine/workshop.js';

const REAL = ['קופסאות ענק עומדות בפינה', 'הבית הזה נראה עכשיו ריק', 'השמש נכנסת דרך החלון', 'ועל הקיר מישהו השאיר סימן דק', 'מפתח ישן נמצא בתוך תיבה', 'של ילד אחד שכבר לא גר שם', 'ואני נוגעת בקו עם כל אצבעותיי', "אכלתי סנדוויץ' וג'ירפה צחקה"];

test('nothing is said before the list is here', () => {
  assert.equal(madeUp('סיפום'), null);
  assert.ok(!measureLyric(['הקירות מספרים סיפום'], { lang: 'he' }).lines[0].faults.some((f) => f.id === 'spelling'));
});

test('real lines pass whole, with prefixes, endings and vowel points', async () => {
  assert.equal(await loadHebrew(), true);
  for (const l of REAL) assert.deepEqual(madeUp(l), [], l);
  assert.deepEqual(madeUp('שָׁלוֹם וּבְרָכָה'), []);
  assert.deepEqual(madeUp('hello 1987 צה"ל'), [], 'other scripts, figures and initials are not judged');
});

test('a made-up word is named, and its line is the first one to repair', async () => {
  await loadHebrew();
  assert.deepEqual(madeUp('הקירות האלה מספרים סיפום'), ['סיפום']);
  const lines = [REAL[0], 'קטמים סיברונאים בלי שם', REAL[2], REAL[3]];
  const m = measureLyric(lines, { lang: 'he', targets: 8 });
  assert.match(m.lines[1].faults.find((f) => f.id === 'spelling').text, /«קטמים» no existe en hebreo/);
  assert.equal(worstLine(m).at, 1);
  assert.ok(m.score < measureLyric([REAL[0], 'כתמים צבעוניים בלי שם', REAL[2], REAL[3]], { lang: 'he', targets: 8 }).score);
});

test('a lyric that comes out with a made-up word is asked for again until its words are real', async () => {
  const asked = [];
  const draft = ['קופסאות ענק עומדות בפינה', 'הבית הזה נראה עכשיו ריק', 'השמש נכנסת דרך החלון', 'ועל הקיר נשאר קטמים דק'];
  const ask = async ({ prompt, format }) => {
    if (!format) return `[Verso]\n${draft.join('\n')}`;
    if (format.properties.hooks) return { title: 'הבית', story: 'הבית ריק', images: ['קופסה', 'חלון', 'קיר', 'סימן', 'מפתח'], hooks: Array(6).fill('הבית הזה נראה ריק') };
    if (/לא קיימת בעברית/.test(prompt)) { asked.push(prompt); return { lines: ['ועל הקיר נשאר סיפום דק', 'ועל הקיר נשאר סימן דק'] }; }
    return { lines: ['ועל הקיר קטמים'] };
  };
  const r = await writeSong({ ask, lang: 'he', theme: 'בית', sections: [{ label: 'Verso' }], care: 'rapido', random: () => 0.4 });
  assert.ok(asked.length >= 1 && asked[0].includes('«קטמים»'));
  assert.ok(r.sections.flatMap((s) => s.lines).every((l) => !madeUp(l).length));
  assert.ok(r.sections[0].lines.includes('ועל הקיר נשאר סימן דק'));
});
