#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Command, Option } from 'commander';
import { splitCommand } from './args.ts';
import { run } from './run.ts';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

// Explicitly typed, so TypeScript knows program.error() never returns
const program: Command = new Command();

program
	.name('onepassword-dotenv')
	.description(
		'Run a command with the fields of a 1Password item injected as env vars.\n\n' +
			'Each field with a label becomes an env var with that label as its name. ' +
			'Concealed fields (passwords, API keys, ...) are resolved by `op run` and masked in the command output; ' +
			'other fields are passed as is.',
	)
	.version(version, '-v, --version', 'show the version number')
	.helpOption('-h, --help', 'show this help')
	.usage('[options] <item> [--] <command> [args...]')
	.argument('<item>', 'name or ID of the 1Password item')
	.argument('<command...>', 'command to run, followed by its arguments')
	.option('-o, --overrides <file>', 'env file whose vars override the ones from 1Password (ignored if the file does not exist)')
	.addOption(
		new Option('--account <account>', '1Password account to use: sign-in address, account ID or user ID').env(
			'OP_ACCOUNT',
		),
	)
	.option('--vault <vault>', 'vault to look up the item in')
	.option('--no-masking', 'do not mask secrets in the command output')
	.passThroughOptions()
	.showHelpAfterError('(run onepassword-dotenv --help for usage)')
	.addHelpText(
		'after',
		`
The options above can go before or right after <item>. Everything after them is the command,
so options of the command are passed to it. Use -- to separate the command when in doubt.

If op says the item isn't an item, it is probably in another account than op's default one:
pass --account (run "op account list" to see your accounts) or set OP_ACCOUNT.

Examples:
  $ onepassword-dotenv "My app - dev" npm run dev
  $ onepassword-dotenv --overrides .env.local "My app - dev" npm run dev
  $ onepassword-dotenv "My app - dev" --overrides .env.local -- node server.js --port 3000
  $ onepassword-dotenv --account my-team.1password.com --vault Development "My app - dev" npm test
  $ onepassword-dotenv "My app - dev" --account my-team.1password.com -- npm test

In package.json:
  "scripts": {
    "dev": "onepassword-dotenv --overrides .env.local \\"My app - dev\\" vite"
  }

Requires the 1Password CLI (op): https://developer.1password.com/docs/cli/get-started/`,
	)
	.action((item: string, commandArgs: string[], options: { overrides?: string; account?: string; vault?: string; masking: boolean }) => {
		let split;
		try {
			split = splitCommand(commandArgs);
		} catch (error) {
			program.error(`error: ${(error as Error).message}`);
		}
		const { command, ...splitOptions } = split;
		const merged = { ...options, ...splitOptions };
		if (!command.length) {
			program.error("error: missing required argument 'command'");
		}
		if (merged.overrides === '') {
			program.error('error: --overrides needs a file path');
		}
		run({ ...merged, item, command });
	});

program.parse();
