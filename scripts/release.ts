// Bumps the version, commits, tags and pushes. The release workflow then publishes the tag to npm.
// Usage: node scripts/release.ts <patch|minor|major>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PARTS = ['patch', 'minor', 'major'];
const BRANCH = 'main';

const part = process.argv[2];
if (!part || !PARTS.includes(part)) {
	console.error(`Usage: node scripts/release.ts <${PARTS.join('|')}>`);
	process.exit(1);
}

function exec(command: string, args: string[]): string {
	return execFileSync(command, args, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }).trim();
}

function step(command: string, args: string[]): void {
	console.log(`> ${command} ${args.join(' ')}`);
	execFileSync(command, args, { stdio: 'inherit' });
}

function fail(message: string): never {
	console.error(`release: ${message}`);
	process.exit(1);
}

// Only release a clean, up-to-date main branch
if (exec('git', ['rev-parse', '--abbrev-ref', 'HEAD']) !== BRANCH) {
	fail(`not on the ${BRANCH} branch`);
}
if (exec('git', ['status', '--porcelain'])) {
	fail('the working tree has uncommitted changes');
}
step('git', ['fetch', 'origin', BRANCH, '--tags']);
if (exec('git', ['rev-parse', 'HEAD']) !== exec('git', ['rev-parse', `origin/${BRANCH}`])) {
	fail(`${BRANCH} is not in sync with origin/${BRANCH}`);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
step(npm, ['run', 'typecheck']);
step(npm, ['test']);
step(npm, ['run', 'build']);

// Bumps the version in package.json and package-lock.json
step(npm, ['exec', '--', 'bump-package-versions', `--part=${part}`, '--strategy=separate', './package.json']);

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const tag = `v${version}`;

step('git', ['add', 'package.json', 'package-lock.json']);
step('git', ['commit', '-m', `Release ${tag}`]);
step('git', ['tag', '-a', tag, '-m', tag]);
step('git', ['push', '--atomic', 'origin', BRANCH, tag]);

console.log(`\nReleased ${tag}: the release workflow publishes it to npm.`);
