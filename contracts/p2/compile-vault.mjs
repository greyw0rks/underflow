import solc from "solc";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const name = process.argv.includes("--treasury")
  ? "TeamTreasury"
  : "MilestoneVault";
const read = (path) => readFileSync(path, "utf8");
const result = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: "Solidity",
      sources: {
        [name + ".sol"]: { content: read("contracts/" + name + ".sol") },
      },
      settings: {
        optimizer: { enabled: true, runs: 200 },
        viaIR: true,
        evmVersion: "cancun",
        outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
      },
    }),
    {
      import: (path) => ({
        contents: read(
          path === "Reporting.sol" || path === "MilestoneVault.sol"
            ? "contracts/" + path
            : "node_modules/" + path,
        ),
      }),
    },
  ),
);
for (const issue of result.errors ?? []) console.error(issue.formattedMessage);
if (result.errors?.some((e) => e.severity === "error")) process.exit(1);
const { abi, evm } = result.contracts[name + ".sol"][name];
mkdirSync(".local", { recursive: true, mode: 0o700 });
writeFileSync(
  ".local/" + name + ".json",
  JSON.stringify({ abi, bytecode: "0x" + evm.bytecode.object }),
);
console.log("Creation bytecode", evm.bytecode.object.length / 2, "bytes");
