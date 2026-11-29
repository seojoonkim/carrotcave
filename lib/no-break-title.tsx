import type { ReactNode } from 'react';

/**
 * Titles such as "1-2반" or "GPT-5" must not break at the hyphen.
 * Browsers treat "-" as a soft wrap opportunity, so a narrow title column
 * split "1-" / "2반" (2026-11-29, lead card). Each whitespace-separated token
 * that has a hyphen between two characters is kept on one line.
 */
const HYPHENATED = /[^\s-]-[^\s-]/;

export function noBreakTitle(title: string): ReactNode {
  if (!HYPHENATED.test(title)) return title;
  return title.split(/(\s+)/).map((token, i) =>
    HYPHENATED.test(token) ? <span key={i} className="cc-nb">{token}</span> : token,
  );
}
