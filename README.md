# onepassword-dotenv

Run a command with the fields of a [1Password](https://1password.com) item injected as env vars, using the
[1Password CLI](https://developer.1password.com/docs/cli/) (`op`).

Keep your project's env vars in a single 1Password item instead of `.env` files on every developer's machine:

```bash
onepassword-dotenv "My app - dev" npm run dev
```

- Every field of the item that has a label becomes an env var, with the label as its name.
- **Concealed** fields (passwords, API keys, ...) are resolved by `op run`, so they are masked in the command output.
- Other fields (text, URL, ...) are passed as they are, so they show up in the output unmasked.
- Built-in fields of login items (username, password, notes) are ignored.
- An optional **overrides** env file lets you replace values locally, e.g. to point to a local database.

## Install

You need Node.js 22.12 or newer and the [1Password CLI](https://developer.1password.com/docs/cli/get-started/),
signed in (`op signin`, or the 1Password desktop app integration).

```bash
npm install --save-dev onepassword-dotenv
```

or globally:

```bash
npm install --global onepassword-dotenv
```

## Usage

```
onepassword-dotenv [options] <item> [--] <command> [args...]
```

| Argument / option        | Description                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `<item>`                 | Name or ID of the 1Password item.                                                                 |
| `<command> [args...]`    | The command to run, with its arguments.                                                           |
| `-o, --overrides <file>` | Env file whose vars override the ones from 1Password. Ignored when the file does not exist.      |
| `--account <account>`    | 1Password account to use: sign-in address, account ID or user ID. Defaults to `$OP_ACCOUNT`, then to `op`'s default account. |
| `--vault <vault>`        | Vault to look up the item in. Needed when the item name is not unique across vaults.             |
| `--no-masking`           | Do not mask secrets in the command output.                                                       |
| `-v, --version`          | Show the version number.                                                                          |
| `-h, --help`             | Show the help.                                                                                    |

The options can go before or right after `<item>`. Everything after them is the command, including its own options, so
`onepassword-dotenv "My item" node --version` runs `node --version`. Put `--` before the command when in doubt.

The exit code of `onepassword-dotenv` is the exit code of the command.

### Examples

```bash
# Run the dev server with the env vars of the "My app - dev" item
onepassword-dotenv "My app - dev" npm run dev

# Values in .env.local win over the ones in 1Password
onepassword-dotenv --overrides .env.local "My app - dev" npm run dev

# The same, with the option after the item and -- before the command
onepassword-dotenv "My app - dev" --overrides .env.local -- node server.js --port 3000

# Use a specific account and vault
onepassword-dotenv --account my-team.1password.com --vault Development "My app - dev" npm test
onepassword-dotenv "My app - dev" --account my-team.1password.com -- npm test
```

In `package.json`:

```json
{
  "scripts": {
    "dev": "onepassword-dotenv --overrides .env.local \"My app - dev\" vite"
  }
}
```

### Setting up the 1Password item

Create an item (any category, for example *API Credential* or *Secure Note*) and add a field per env var:

| Field label    | Field type | Env var                                          |
| -------------- | ---------- | ------------------------------------------------ |
| `API_URL`      | Text       | `API_URL=https://api.example.com`                |
| `API_KEY`      | Password   | `API_KEY=<secret>` (masked in the output)        |
| `DB_PASSWORD`  | Password   | `DB_PASSWORD=<secret>` (masked in the output)    |

Labels must be valid env var names (letters, digits and `_`, not starting with a digit). Fields with other labels are
skipped with a warning.

### "isn't an item"

When `op` says the item isn't an item, it is most likely in another 1Password account than `op`'s default one. Pass
the account with `--account` (`op account list` shows your accounts), or set it for your shell:

```bash
export OP_ACCOUNT=my-team.1password.com
```

### Overrides file

The overrides file is a regular `.env` file. Every var in it replaces the 1Password field with the same name, and vars
that are not in 1Password are added. Add it to your `.gitignore`:

```dotenv
# .env.local
DATABASE_URL=postgres://localhost:5432/my_app
DEBUG=true
```

## How it works

1. `op item get <item> --format json` fetches the item.
2. Concealed fields are written as secret references (`API_KEY=op://<vault id>/<item id>/<field id>`) to a temporary
   env file, readable only by you. It contains no secret values and is deleted when the command exits.
3. `op run --env-file=<that file> -- <command>` resolves the references, masks them in the output and starts the
   command. Plain fields and the overrides are passed to it as regular env vars.

## Development

```bash
npm install
npm run typecheck
npm test          # uses a fake op CLI from test/fixtures, no 1Password account needed
npm run build     # compiles src/ to dist/
```

### Releasing

```bash
npm run release:patch   # or release:minor, release:major
```

The release script checks that `main` is clean and in sync with GitHub, runs the checks, bumps the version in
`package.json` and `package-lock.json` with [bump-package-versions](https://www.npmjs.com/package/bump-package-versions),
then commits, tags (`vX.Y.Z`) and pushes. The [Release workflow](.github/workflows/release.yml) then publishes the tag
to npm with provenance and creates a GitHub release.

Publishing needs one of these, set up once:

- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers) for this repository and the `release.yml`
  workflow (recommended, no token to rotate), or
- an npm automation token in the `NPM_TOKEN` repository secret.

Trusted publishing can only be set up for a package that exists on npm, so the very first version needs the token (or a
manual `npm publish`).

## License

[MIT](LICENSE)
