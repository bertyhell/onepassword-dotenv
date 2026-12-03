import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splitCommand } from '../src/args.ts';
import { buildItemEnv, type OpItem } from '../src/env.ts';

describe('splitCommand', () => {
	it('returns the command as is', () => {
		assert.deepEqual(splitCommand(['npm', 'run', 'dev', '--port', '3000']), {
			command: ['npm', 'run', 'dev', '--port', '3000'],
		});
	});

	it('takes off a leading --overrides <file>', () => {
		assert.deepEqual(splitCommand(['--overrides', '.env.local', 'npm', 'start']), {
			command: ['npm', 'start'],
			overrides: '.env.local',
		});
		assert.deepEqual(splitCommand(['-o', '.env.local', 'npm', 'start']), {
			command: ['npm', 'start'],
			overrides: '.env.local',
		});
	});

	it('takes off a leading --overrides=<file>', () => {
		assert.deepEqual(splitCommand(['--overrides=.env.local', 'npm', 'start']), {
			command: ['npm', 'start'],
			overrides: '.env.local',
		});
	});

	it('takes off a leading -- separator', () => {
		assert.deepEqual(splitCommand(['--overrides', '.env', '--', 'node', '--help']), {
			command: ['node', '--help'],
			overrides: '.env',
		});
	});

	it('takes off --account, --vault and --no-masking', () => {
		assert.deepEqual(splitCommand(['--account', 'team.1password.com', '--vault=Dev', '--no-masking', '-o', '.env', '--', 'npm', 'start']), {
			command: ['npm', 'start'],
			overrides: '.env',
			account: 'team.1password.com',
			vault: 'Dev',
			masking: false,
		});
	});

	it('leaves unknown options to the command', () => {
		assert.deepEqual(splitCommand(['--port', '3000', 'x']), { command: ['--port', '3000', 'x'] });
	});

	it('leaves --overrides after the command to the command', () => {
		assert.deepEqual(splitCommand(['tool', '--overrides', 'x']).command, ['tool', '--overrides', 'x']);
		assert.deepEqual(splitCommand(['--', '--overrides', 'x']).command, ['--overrides', 'x']);
	});

	it('throws when the file is missing', () => {
		assert.throws(() => splitCommand(['--overrides']), /'--overrides <file>' argument missing/);
		assert.throws(() => splitCommand(['--account']), /'--account <account>' argument missing/);
	});
});

describe('buildItemEnv', () => {
	const item: OpItem = {
		id: 'item1',
		vault: { id: 'vault1' },
		fields: [
			{ id: 'password', type: 'CONCEALED', purpose: 'PASSWORD', label: 'password', value: 'pw' },
			{ id: 'notesPlain', type: 'STRING', purpose: 'NOTES', label: 'notesPlain', value: 'notes' },
			{ id: 'f1', type: 'STRING', label: 'API_URL', value: 'https://api.example.com' },
			{ id: 'f2', type: 'CONCEALED', label: 'API_KEY', value: 'secret' },
			{ id: 'f3', type: 'CONCEALED', label: 'DB_PASSWORD', value: 'secret' },
			{ id: 'f4', type: 'STRING', label: 'EMPTY' },
			{ id: 'f5', type: 'STRING', label: '' },
			{ id: 'f6', type: 'STRING', label: 'has space', value: 'x' },
		],
	};

	it('passes concealed fields as secret references and other fields as values', () => {
		assert.deepEqual(buildItemEnv(item), {
			secretRefs: 'API_KEY=op://vault1/item1/f2\nDB_PASSWORD=op://vault1/item1/f3',
			plainEnv: { API_URL: 'https://api.example.com', EMPTY: '' },
			skipped: ['has space'],
		});
	});

	it('leaves out fields that are overridden', () => {
		const env = buildItemEnv(item, { API_KEY: 'local', API_URL: 'http://localhost' });
		assert.equal(env.secretRefs, 'DB_PASSWORD=op://vault1/item1/f3');
		assert.deepEqual(env.plainEnv, { EMPTY: '' });
	});

	it('handles an item without fields', () => {
		assert.deepEqual(buildItemEnv({ id: 'i', vault: { id: 'v' } }), { secretRefs: '', plainEnv: {}, skipped: [] });
	});
});
