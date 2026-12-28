// The Hebrew words a small model makes up are told apart from the real ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadHebrew, madeUp } from '../js/engine/hebrew-words.js';
import { measureLyric } from '../js/engine/lyric-measure.js';
import { worstLine } from '../js/engine/workshop.js';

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
