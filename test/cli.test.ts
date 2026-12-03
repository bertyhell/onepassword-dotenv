import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));

// Prints the env vars the command received, and its arguments, as JSON
const printEnv = [
	process.execPath,
	'-e',
	'const { API_URL, API_KEY, DB_PASSWORD, LOCAL_ONLY, OP_RUN_ARGS } = process.env; console.log(JSON.stringify({ API_URL, API_KEY, DB_PASSWORD, LOCAL_ONLY, OP_RUN_ARGS, args: process.argv.slice(1) }))',
	'--',
];

function runCli(...args: string[]) {
	const result = spawnSync(process.execPath, [cli, ...args], {
		encoding: 'utf8',
		env: { ...process.env, OP_ACCOUNT: '', PATH: `${fixtures}${delimiter}${process.env.PATH}` },
	});
	return {
		status: result.status,
		stdout: result.stdout,
		stderr: result.stderr,
		json: () => JSON.parse(result.stdout),
	};
}

describe('onepassword-dotenv', { skip: process.platform === 'win32' && 'fake op is a shell script' }, () => {
	let tempDir: string;
	let overridesFile: string;

	before(() => {
		chmodSync(join(fixtures, 'op'), 0o755);
		tempDir = mkdtempSync(join(tmpdir(), 'onepassword-dotenv-test-'));
		overridesFile = join(tempDir, '.env.local');
		writeFileSync(overridesFile, 'API_KEY=local-key\nLOCAL_ONLY=yes\n');
	});

	after(() => rmSync(tempDir, { recursive: true, force: true }));

	it('injects the item fields', () => {
		const result = runCli('My item', ...printEnv);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(result.json(), {
			API_URL: 'https://api.example.com',
			API_KEY: 'resolved(op://vault1/item1/f2)',
			DB_PASSWORD: 'resolved(op://vault1/item1/f3)',
			OP_RUN_ARGS: '',
			args: [],
		});
		assert.match(result.stderr, /skipping field "not valid"/);
	});

	for (const [name, args] of [
		['before the item', ['--overrides', '<file>', 'My item']],
		['after the item', ['My item', '--overrides', '<file>']],
		['with = after the item', ['My item', '--overrides=<file>']],
		['short, before the item', ['-o', '<file>', 'My item']],
	] as const) {
		it(`applies overrides given ${name}`, () => {
			const result = runCli(...args.map((arg) => arg.replace('<file>', overridesFile)), ...printEnv);
			assert.equal(result.status, 0, result.stderr);
			const env = result.json();
			assert.equal(env.API_KEY, 'local-key');
			assert.equal(env.LOCAL_ONLY, 'yes');
			assert.equal(env.API_URL, 'https://api.example.com');
		});
	}

	it('ignores an overrides file that does not exist', () => {
		const result = runCli('--overrides', join(tempDir, 'missing'), 'My item', ...printEnv);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.json().API_KEY, 'resolved(op://vault1/item1/f2)');
	});

	it('passes options after the item to the command', () => {
		const result = runCli('My item', ...printEnv, '--help', '--version', '-o', 'x');
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(result.json().args, ['--help', '--version', '-o', 'x']);
	});

	it('accepts -- before the command', () => {
		const result = runCli('My item', '--', ...printEnv, '--port', '3000');
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(result.json().args, ['--port', '3000']);
	});

	it('passes --account and --no-masking to op run', () => {
		const result = runCli('--account', 'team.example.com', '--no-masking', 'My item', ...printEnv);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.json().OP_RUN_ARGS, '--account team.example.com --no-masking');
	});

	it('accepts --account and --no-masking right after the item', () => {
		const result = runCli('My item', '--account=team.example.com', '--no-masking', '--', ...printEnv);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.json().OP_RUN_ARGS, '--account team.example.com --no-masking');
	});

	it('exits with the exit code of the command', () => {
		const result = runCli('My item', process.execPath, '-e', 'process.exit(3)');
		assert.equal(result.status, 3);
	});

	it('fails when the item does not exist', () => {
		const result = runCli('Unknown', ...printEnv);
		assert.equal(result.status, 1);
		assert.match(result.stderr, /could not get item "Unknown"/);
		assert.match(result.stderr, /pass --account/);
	});

	it('fails without a command', () => {
		const result = runCli('My item');
		assert.equal(result.status, 1);
		assert.match(result.stderr, /missing required argument 'command'/);
	});

	it('fails without an item', () => {
		const result = runCli();
		assert.equal(result.status, 1);
		assert.match(result.stderr, /missing required argument 'item'/);
	});

	it('shows help', () => {
		const result = runCli('--help');
		assert.equal(result.status, 0);
		assert.match(result.stdout, /Usage: onepassword-dotenv \[options\] <item> \[--\] <command> \[args\.\.\.\]/);
		assert.match(result.stdout, /--overrides <file>/);
		assert.match(result.stdout, /Examples:/);
	});
});
