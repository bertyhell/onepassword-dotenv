import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { buildItemEnv, type OpItem } from './env.ts';

export interface RunOptions {
	item: string;
	command: string[];
	overrides?: string;
	account?: string;
	vault?: string;
	masking: boolean;
}

function accountArgs(account?: string): string[] {
	return account ? ['--account', account] : [];
}

function opNotFound(error: unknown): boolean {
	return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

const OP_NOT_FOUND =
	'onepassword-dotenv: the 1Password CLI (op) was not found on your PATH. Install it: https://developer.1password.com/docs/cli/get-started/';

function readOverrides(file?: string): Record<string, string | undefined> {
	if (!file || !existsSync(file)) {
		return {};
	}
	return parseEnv(readFileSync(file, 'utf8'));
}

function getItem(options: RunOptions): OpItem {
	const args = ['item', 'get', options.item, '--format', 'json', ...accountArgs(options.account)];
	if (options.vault) {
		args.push('--vault', options.vault);
	}
	try {
		return JSON.parse(execFileSync('op', args, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }));
	} catch (error) {
		if (opNotFound(error)) {
			console.error(OP_NOT_FOUND);
		} else {
			console.error(`onepassword-dotenv: could not get item "${options.item}" from 1Password`);
			if (!options.account) {
				console.error(
					'onepassword-dotenv: if the item is in another account than your default one, pass --account <sign-in address> ' +
						'(see "op account list") or set OP_ACCOUNT',
				);
			}
		}
		process.exit(1);
	}
}

/**
 * Runs the command with the env vars of the 1Password item injected, and exits with the command's exit code.
 * Env vars in the overrides file win over the ones from 1Password.
 */
export function run(options: RunOptions): void {
	const overrides = readOverrides(options.overrides);
	const item = getItem(options);
	const { secretRefs, plainEnv, skipped } = buildItemEnv(item, overrides);

	for (const label of skipped) {
		console.error(`onepassword-dotenv: skipping field "${label}": not a valid env var name`);
	}

	const tempDir = mkdtempSync(join(tmpdir(), 'onepassword-dotenv-'));
	const envFile = join(tempDir, '.env');
	writeFileSync(envFile, secretRefs, { mode: 0o600 });
	const cleanUp = () => rmSync(tempDir, { recursive: true, force: true });

	const opArgs = ['run', ...accountArgs(options.account), `--env-file=${envFile}`];
	if (!options.masking) {
		opArgs.push('--no-masking');
	}

	const child = spawn('op', [...opArgs, '--', ...options.command], {
		stdio: 'inherit',
		// Passed outside the env file, op run would otherwise override them
		env: { ...process.env, ...plainEnv, ...overrides },
	});

	for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
		process.on(signal, () => child.kill(signal));
	}

	child.on('error', (error) => {
		cleanUp();
		console.error(opNotFound(error) ? OP_NOT_FOUND : `onepassword-dotenv: ${error.message}`);
		process.exit(1);
	});

	child.on('exit', (code, signal) => {
		cleanUp();
		if (signal) {
			process.removeAllListeners(signal);
			process.kill(process.pid, signal);
		} else {
			process.exit(code ?? 1);
		}
	});
}
