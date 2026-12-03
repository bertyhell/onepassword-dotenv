export interface SplitCommand {
	command: string[];
	overrides?: string;
}

/**
 * Options after the item name are passed through to the command, so the overrides option given between
 * the item and the command (`opdotenv <item> --overrides .env <command>`) has to be taken off here.
 * A leading `--` separator is removed too.
 */
export function splitCommand(args: string[]): SplitCommand {
	const rest = [...args];
	let overrides: string | undefined;

	for (;;) {
		const arg = rest[0];
		if (arg === '--overrides' || arg === '-o') {
			if (rest.length < 2) {
				throw new Error(`option '${arg} <file>' argument missing`);
			}
			overrides = rest[1];
			rest.splice(0, 2);
		} else if (arg?.startsWith('--overrides=')) {
			overrides = arg.slice('--overrides='.length);
			rest.shift();
		} else {
			break;
		}
	}

	if (rest[0] === '--') {
		rest.shift();
	}

	return { command: rest, overrides };
}
