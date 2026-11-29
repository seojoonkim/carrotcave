import { writeFileSync } from 'node:fs';
import * as mod from '../app/opengraph-image.tsx';
type Route = () => Promise<Response>;
const entry = (mod as { default?: unknown }).default;
const Image = ((entry as { default?: unknown } | undefined)?.default ?? entry) as Route;
writeFileSync('/tmp/og-home.png', Buffer.from(await (await Image()).arrayBuffer())); console.log('ok');
