// Stops a release whose version numbers do not agree. Optional argument: the release tag, which must
// match too. Run from the repo root: node scripts/check-versions.mjs [tag]
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const manifest = read('manifest.json');
const versions = read('versions.json');
const { version } = read('package.json');
const tag = process.argv[2];

const problems = [];
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) problems.push(`manifest.json version "${manifest.version}" is not x.y.z`);
if (version !== manifest.version) problems.push(`package.json is ${version}, manifest.json is ${manifest.version}`);
if (versions[manifest.version] !== manifest.minAppVersion) {
	problems.push(`versions.json should have "${manifest.version}": "${manifest.minAppVersion}"`);
}
if (tag !== undefined && tag !== manifest.version) problems.push(`the tag is ${tag}, manifest.json is ${manifest.version}`);

if (problems.length > 0) {
	console.error(`Versions do not agree:\n- ${problems.join('\n- ')}\nUse "npm version x.y.z --no-git-tag-version" to change the version.`);
	process.exit(1);
}
console.log(`Version ${manifest.version}, needs Obsidian ${manifest.minAppVersion}.`);
