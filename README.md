# Soroban Sandbox

[![CI](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/ci.yml)
[![Docs](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/docs.yml/badge.svg)](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/docs.yml)
[![Security](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/security.yml/badge.svg)](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/security.yml)
[![Malware guard](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/malware-guard.yml/badge.svg)](https://github.com/Mike008-Div/Soroban_sandbox/actions/workflows/malware-guard.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**A repeatable local workflow CLI and dashboard for Soroban smart-contract developers that complements `stellar-cli` and `stellar/quickstart` by automating node startup, friendbot seeding, WASM deployment, and JSON scenario regression runs.**

Soroban Sandbox does not replace `stellar-cli`, `soroban-sdk`, or `stellar/quickstart` — it orchestrates them into a deterministic, CI-friendly `init → seed → deploy → run → reset` loop backed by a lightweight `.sandbox/` state directory and an optional local React dashboard.

---

## Architecture

```text
  sandbox CLI (src/index.js)
     ├── init / logs / reset ──▶ Docker (stellar/quickstart) or Testnet/Futurenet RPC
     ├── seed / deploy / contracts ──▶ Friendbot + soroban CLI ──▶ .sandbox/*.json
     └── run <scenario.json> ──▶ Ajv schema + preflight checks ──▶ soroban contract invoke
                                        ▲
                                        │ reads state & invokes scenarios
                               Express API (src/server.js :4545)
                                        ▲
                                        │ HTTP /api/{status,accounts,contracts,run}
                               React Dashboard (web/src/App.jsx)
```

See [docs/architecture.md](docs/architecture.md) for the full Mermaid flow and module boundaries.

---

## Quickstart (5 minutes)

### Prerequisites

- **Node.js 18+** (tested on Node 20 and 22)
- **Docker** (for local `--network standalone` nodes via `stellar/quickstart`)
- **Stellar / Soroban CLI** (`soroban` / `stellar` on `PATH`)
- **Rust toolchain** with `wasm32-unknown-unknown` (to compile `examples/contracts/token` or your own contracts; on Windows, install Visual Studio Build Tools with *Desktop development with C++* for `link.exe`)

Or open the repository in a pre-configured [Dev Container](.devcontainer/devcontainer.json) with Node 20, Rust (`wasm32-unknown-unknown`), and Docker tooling.

### 1. One-command setup

```bash
git clone https://github.com/Mike008-Div/Soroban_sandbox.git
cd Soroban_sandbox
npm run setup
```

`npm run setup` installs root and `web/` dependencies and checks for `node`, `docker`, `cargo`, and `soroban` on your `PATH`.

### 2. Run the seeded token walkthrough

```bash
# Build and test the example Rust contract
npm run contract:test
npm run contract:build

# Start the local node, seed alice & bob from examples/sandbox.config.json, deploy, and run
node src/index.js init
node src/index.js seed --config examples/sandbox.config.json
node src/index.js deploy examples/contracts/token/target/wasm32-unknown-unknown/release/sandbox_token.wasm --as alice --name token
node src/index.js run examples/token.scenario.json
node src/index.js status
node src/index.js reset
```

### 3. Launch the local dashboard

```bash
npm run dashboard:build
node src/index.js ui --port 4545
```

Open `http://localhost:4545` to inspect node status, seeded public keys (secret keys are always stripped), deployed contracts, and run scenario files interactively. For hot-reload development, run `node src/index.js ui` alongside `cd web && npm run dev` (Vite proxies `/api` to `:4545`).

---

## Modules

| Module | Label | Owned paths | Docs |
|---|---|---|---|
| **1 — CLI Core & Lifecycle** | `module:cli-core` | `src/index.js`, `src/commands/{init,status,logs,reset,completion}.js`, `src/lib/{logger,shell,shutdown,gitignore}.js` | [docs/modules/cli-core.md](docs/modules/cli-core.md) |
| **2 — Seeding, Deploy & State** | `module:seed-deploy` | `src/commands/{seed,deploy,contracts}.js`, `src/lib/{retry,state}.js` | [docs/modules/seed-deploy.md](docs/modules/seed-deploy.md) |
| **3 — Schema & Scenarios** | `module:scenarios` | `src/commands/run.js`, `src/lib/{runScenario,schemas,validate}.js`, `examples/*.json` | [docs/modules/scenarios.md](docs/modules/scenarios.md) |
| **4 — Express API & Dashboard** | `module:dashboard` | `src/commands/ui.js`, `src/server.js`, `web/**` | [docs/modules/dashboard.md](docs/modules/dashboard.md) |
| **5 — Contracts, Integration & DX** | `module:contracts-dx` | `examples/contracts/token/**`, `integration/lifecycle.js`, `docs/**`, `scripts/**`, `.github/**` | [docs/modules/contracts-dx.md](docs/modules/contracts-dx.md) |

---

## Commands

| Command | Description |
|---|---|
| `sandbox init` | Starts `stellar/quickstart` (`standalone`) or connects to `testnet`/`futurenet`, polling RPC `getHealth` |
| `sandbox seed` | Validates `sandbox.config.json`, generates `Keypair.random()` accounts, funds via Friendbot with retries |
| `sandbox deploy <wasmPath>` | Deploys `.wasm` via `soroban contract deploy` and records contract metadata in `.sandbox/contracts.json` |
| `sandbox run <scenarioPath>` | Validates JSON schema + account/contract references and executes scenario steps; exits `1` on failure |
| `sandbox status` | Displays running network, RPC URL, passphrase, seeded accounts (secrets stripped), and deployed contracts |
| `sandbox ui` | Starts the Express API and serves the built React dashboard (`web/dist/`) |
| `sandbox contracts [name]` | Lists recorded contracts or inspects a contract's WASM hash and interface via `soroban contract info` |
| `sandbox logs` | Streams or tails `docker logs` for the running `soroban-sandbox-node` container |
| `sandbox reset` | Stops the local Docker container (if any) and clears `.sandbox/` state (`--dry-run` supported) |
| `sandbox completion <shell>` | Outputs shell completions for `bash`, `zsh`, `powershell`, or `fish` |

---

## Configuration

| Option / Artifact | Default | Description |
|---|---|---|
| `--network <name>` (`init`) | `standalone` | Target `standalone` (local Docker), `testnet`, or `futurenet` |
| `--port <port>` (`init`) | `8000` | Host port mapped to container port `8000` for standalone RPC/Friendbot |
| `--health-retries <n>` / `--health-delay <ms>` (`init`) | `30` / `2000` | RPC `getHealth` polling attempts and interval |
| `-c, --config <path>` (`seed`) | `sandbox.config.json` | Account seed configuration matching `CONFIG_SCHEMA` |
| `--retries <n>` (`seed`) | `3` | Exponential backoff retry count for Friendbot requests |
| `--as <account>` / `--name <alias>` (`deploy`) | First account / WASM filename | Signer alias and registered contract name |
| `-p, --port <port>` (`ui`) | `4545` | HTTP port for Express API + dashboard |
| `--json` / `-q, --quiet` | `false` | Machine-readable JSON output or reduced console logging |
| `--dry-run` (`reset`) | `false` | Preview container stop and `.sandbox/` cleanup without modifying state |
| `.sandbox/{state,accounts,contracts}.json` | Created in `cwd` | Runtime state persisted locally (must remain gitignored) |

See [docs/configuration.md](docs/configuration.md) for full JSON schemas and remote network endpoints.

---

## Testing & Verification

```bash
npm test                  # Fast unit tests (node --test, no Docker required)
npm run lint              # Syntax and JSON checks across src/, test/, scripts/, and examples/
npm run docs:check        # Verify internal Markdown links across README.md and docs/
npm run dashboard:build   # Build the React dashboard into web/dist/
npm run contract:test     # Run Rust unit tests in examples/contracts/token
npm run test:integration  # End-to-end Docker + soroban CLI lifecycle (integration/lifecycle.js)
```

---

## Documentation & Community

- [Documentation Index](docs/README.md) — [Install](docs/install.md) · [Configuration](docs/configuration.md) · [Architecture](docs/architecture.md) · [Troubleshooting](docs/troubleshooting.md)
- [ISSUES.md](ISSUES.md) — Scoped backlog mapped 1:1 to GitHub issues and module labels
- [CONTRIBUTING.md](CONTRIBUTING.md) — Claiming issues, PR rules, and testing requirements
- [SECURITY.md](SECURITY.md) — Vulnerability reporting and contributor supply-chain rules
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) · [LICENSE](LICENSE) (MIT)
