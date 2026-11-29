// Renders share cards through the real route files (what production serves) to /tmp for review.
import { writeFileSync } from 'node:fs';
import { posts } from '../data/posts.ts';
import * as postRoute from '../app/posts/[slug]/opengraph-image.tsx';
import * as voiceRoute from '../app/voices/[slug]/opengraph-image.tsx';
import * as homeRoute from '../app/opengraph-image.tsx';
type Route = (props?: { params: Promise<{ slug: string }> }) => Promise<Response>;
const fn = (m: unknown): Route => {
  const entry = (m as { default?: unknown }).default;
  return ((entry as { default?: unknown } | undefined)?.default ?? entry) as Route;
};
for (const slug of process.argv.slice(2)) {
  const res = slug === 'home'
    ? await fn(homeRoute)()
    : posts.some((p) => p.slug === slug)
      ? await fn(postRoute)({ params: Promise.resolve({ slug }) })
      : await fn(voiceRoute)({ params: Promise.resolve({ slug }) });
  writeFileSync(`/tmp/og2-${slug}.png`, Buffer.from(await res.arrayBuffer()));
  console.log('ok', slug, `/tmp/og2-${slug}.png`);
}
