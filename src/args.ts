export interface SplitCommand {
	command: string[];
	overrides?: string;
	account?: string;
	vault?: string;
	/** false when --no-masking was given */
	masking?: boolean;
}

type ValueOption = 'overrides' | 'account' | 'vault';

const VALUE_OPTIONS: Record<string, ValueOption> = {
	'--overrides': 'overrides',
	'-o': 'overrides',
	'--account': 'account',
	'--vault': 'vault',
};

/**
 * Options after the item name are passed through to the command, so onepassword-dotenv's own options given between
 * the item and the command (`onepassword-dotenv <item> --account my.1password.com --overrides .env <command>`)
 * have to be taken off here. A `--` separator after them is removed too.
 */
export function splitCommand(args: string[]): SplitCommand {
	const rest = [...args];
	const result: SplitCommand = { command: rest };

	for (;;) {
		const arg = rest[0];
		if (arg === undefined) {
			break;
		}
		const [name, inlineValue] = arg.startsWith('--') && arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
		const option = VALUE_OPTIONS[name];

		if (option && inlineValue !== undefined) {
			result[option] = inlineValue;
			rest.shift();
		} else if (option) {
			if (rest.length < 2) {
				throw new Error(`option '${arg} <${option === 'overrides' ? 'file' : option}>' argument missing`);
			}
			result[option] = rest[1];
			rest.splice(0, 2);
		} else if (arg === '--no-masking') {
			result.masking = false;
			rest.shift();
		} else {
			break;
		}
	}

	if (rest[0] === '--') {
		rest.shift();
	}

	return result;
}
