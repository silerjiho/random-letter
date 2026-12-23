// Turns private/letters.txt and private/banned.txt into private/load.sql for the Supabase SQL editor.
// Safe to run again after adding lines: existing rows are kept.
import fs from 'node:fs'

const read = (name) => fs.readFileSync(new URL(`../private/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const quote = (text) => `'${text.replaceAll("'", "''")}'`

// letters are separated by a line containing only ---
const letters = read('letters.txt').split(/^---$/m).map((s) => s.trim()).filter(Boolean)
const words = read('banned.txt').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'))
const tooLong = letters.filter((body) => [...body].length > 500)
if (!letters.length || !words.length || tooLong.length) {
  throw new Error(`check the input: ${letters.length} letters, ${words.length} words, ${tooLong.length} over 500 characters`)
}

const sql = `insert into public.letters (body) values
${letters.map((body) => `(${quote(body)})`).join(',\n')}
on conflict (md5(body)) where author_id is null do nothing;

insert into public.word_filters (word, allowed) values
${words.map((w) => (w.startsWith('+') ? `(${quote(w.slice(1))}, true)` : `(${quote(w)}, false)`)).join(',\n')}
on conflict (word) do update set allowed = excluded.allowed;
`
fs.writeFileSync(new URL('../private/load.sql', import.meta.url), sql)
console.log(`private/load.sql: ${letters.length} letters, ${words.length} words`)
