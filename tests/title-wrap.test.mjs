// 2026-11-29 Simon: "히어로 카드 제목 줄바꿈 이상해. 가로 여유 있는데 너무 빨리 바꿨어."
// The lead title "부산일과학고 1-2반 학생들은 왜 학원을 줄였는가" broke inside "1-2반" (hyphen = soft wrap
// opportunity) and ran to three ~245px lines in a 432px column.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const helper = read('lib/no-break-title.tsx');
const list = read('components/ArchiveList.tsx');
const post = read('components/views/PostView.tsx');
const css = read('app/globals.css');
const readingEnd = read('public/reading-end.css');

const HYPHENATED = new RegExp(helper.match(/const HYPHENATED = \/(.+)\/;/)[1]);

test('hyphenated tokens are detected, plain titles and spaced dashes are not', () => {
  for (const t of ['부산일과학고 1-2반 학생들은', 'GPT-5 이후', 'K-POP의 다음 챕터']) assert.ok(HYPHENATED.test(t), t);
  for (const t of ['식지 않는 메아리', 'A - B', '끝-', '-시작', 'a--b']) assert.ok(!HYPHENATED.test(t), t);
});

test('lead, row and post titles all render through noBreakTitle', () => {
  assert.match(list, /<h2>\{noBreakTitle\(lead\.title\)\}/);
  assert.match(list, /<h2>\{noBreakTitle\(entry\.title\)\}/);
  assert.match(post, /<h1>\s*\{noBreakTitle\(post\.title\)\}\s*<\/h1>/);
  assert.match(helper, /className="cc-nb"/);
  assert.match(css, /\.cc-nb\{white-space:nowrap\}/);
});

test('post title fills its lines instead of balancing them short', () => {
  const rule = readingEnd.match(/\.post-reader-article \.post-reader-header h1\{[^}]*\}/)[0];
  assert.match(rule, /text-wrap:pretty/);
  assert.doesNotMatch(rule, /text-wrap:balance/);
  // The title uses the same column as the body (760px), not a narrower 680px box.
  assert.match(rule, /max-width:none/);
});
