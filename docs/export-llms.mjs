import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep docmd's served files intact. The copies in Git link to Markdown beside them.
const { pages } = JSON.parse(readFileSync('build/llms.json', 'utf8'));
const prefix = process.env.DOCMD_SITE_URL ? new URL(process.env.DOCMD_SITE_URL).pathname : '/';
const links = new Map();
for (const { url } of pages) {
	const path = new URL(url).pathname.slice(prefix.length).replace(/^\/|\/$/g, '');
	const source = [`${path}.md`, join(path, 'index.md'), join(path, 'README.md')].find(existsSync);
	if (!source) throw new Error(`No Markdown source for ${url}`);
	links.set(url, source);
	links.set(`/${path}`, source);
	links.set(`/${path}/`, source);
}

for (const file of ['llms.txt', 'llms-full.txt']) {
	const content = readFileSync(`build/${file}`, 'utf8');
	const local = content.replace(/\]\(([^\s)#]+)(#[^\s)]*)?\)/g, (match, target, anchor = '') =>
		links.has(target) ? `](${links.get(target)}${anchor})` : match
	);
	writeFileSync(file, `${local.trimEnd()}\n`);
}
