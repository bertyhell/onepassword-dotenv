export interface OpField {
	id: string;
	type?: string;
	label?: string;
	purpose?: string;
	value?: string;
}

export interface OpItem {
	id: string;
	vault: { id: string };
	fields?: OpField[];
}

export interface ItemEnv {
	/** Contents of the env file passed to `op run`: one `NAME=op://vault/item/field` reference per line */
	secretRefs: string;
	/** Non-secret values, passed to the child process as regular env vars */
	plainEnv: Record<string, string>;
	/** Field labels that were skipped because they are not valid env var names */
	skipped: string[];
}

const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Maps the fields of a 1Password item to env vars.
 * Fields with a purpose (username, password, notes of login items) and fields without a label are ignored,
 * as are fields that are present in the overrides.
 */
export function buildItemEnv(item: OpItem, overrides: Record<string, string | undefined> = {}): ItemEnv {
	const skipped: string[] = [];
	const fields = (item.fields ?? []).filter((field): field is OpField & { label: string } => {
		if (field.purpose || !field.label || field.label in overrides) {
			return false;
		}
		if (!ENV_NAME.test(field.label)) {
			skipped.push(field.label);
			return false;
		}
		return true;
	});

	// Concealed fields are passed as secret references, so op run resolves them and masks them in the output
	const secretRefs = fields
		.filter((field) => field.type === 'CONCEALED')
		.map((field) => `${field.label}=op://${item.vault.id}/${item.id}/${field.id}`)
		.join('\n');

	// Other fields are not secret: pass them as is, so they are not masked
	const plainEnv = Object.fromEntries(
		fields.filter((field) => field.type !== 'CONCEALED').map((field) => [field.label, field.value ?? '']),
	);

	return { secretRefs, plainEnv, skipped };
}
