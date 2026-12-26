# Environment and Verified Package Versions

## Probe provenance

- Research date: 2026-12-12.
- Probe root: `research/_probe/`.
- Installation command: `npm install mineflayer minecraft-protocol minecraft-data prismarine-world prismarine-chunk prismarine-registry prismarine-chat mineflayer-pathfinder socks proxy-agent`.
- Install result: **116 packages added; 117 audited; exit code 0**. No peer/optional dependency installation failure occurred. npm reported six moderate audit findings and deprecation warnings for transitive `uuid@8.3.2` and `uuid@10.0.0`; these do not alter the resolved versions below.
- Exact direct and transitive resolutions, integrity hashes, and dependency edges are preserved in `research/_probe/package-lock.json`.

## Execution environment

| Property | Observed value | Acquisition |
|---|---|---|
| OS | Windows 11 Pro, 64-bit, version `10.0.26300` | `Get-CimInstance Win32_OperatingSystem` |
| Kernel string | `Microsoft Windows NT 10.0.26300.0` | `[System.Environment]::OSVersion.VersionString` |
| CPU | Intel Pentium Gold G5400 @ 3.70 GHz | `Get-CimInstance Win32_Processor` |
| Logical processors | 4 | `Win32_Processor.NumberOfLogicalProcessors` |
| Physical RAM | 8,440,754,176 bytes (7.86 GiB) | `Win32_OperatingSystem.TotalVisibleMemorySize * 1024` |
| Node.js | `v24.22.3` (`win32`, `x64`) | `node -v`; `node -p "process.platform"`; `node -p "process.arch"` |
| npm | `11.16.0` | `npm -v` |

Benchmark numbers from this host must not be generalized to a Linux production VPS. This is a memory-constrained, four-logical-processor Windows host; worker and multi-client tests are especially sensitive to host load.

## Exact direct dependency resolutions

| Package | Resolved version | Manifest module format | Declared Node engine | Evidence |
|---|---:|---|---|---|
| `mineflayer` | `4.39.0` | CommonJS (no `type` field) | `>=22` | `mineflayer@4.39.0:package.json:L2-L6,L19-L21` |
| `minecraft-protocol` | `1.68.0` | CommonJS (no `type` field) | `>=22` | `minecraft-protocol@1.68.0:package.json:L2-L7,L31-L33` |
| `minecraft-data` | `3.119.0` | CommonJS (no `type` field) | none declared | `minecraft-data@3.119.0:package.json:L2-L6` |
| `prismarine-world` | `3.7.0` | CommonJS (no `type` field) | `>=8.0.0` | `prismarine-world@3.7.0:package.json:L1-L6,L24-L26` |
| `prismarine-chunk` | `1.41.0` | CommonJS (no `type` field) | `>=14` | `prismarine-chunk@1.41.0:package.json:L1-L6,L55-L57` |
| `prismarine-registry` | `1.12.0` | CommonJS (no `type` field) | none declared | `prismarine-registry@1.12.0:package.json:L1-L6` |
| `prismarine-chat` | `1.13.0` | CommonJS (no `type` field) | none declared | `prismarine-chat@1.13.0:package.json:L1-L6` |
| `mineflayer-pathfinder` | `2.4.5` | CommonJS (no `type` field) | none declared | `mineflayer-pathfinder@2.4.5:package.json:L1-L6` |
| `socks` | `2.8.11` | CommonJS (no `type` field) | `>=10.0.0`; npm `>=3.0.0` | `socks@2.8.11:package.json:L1-L7,L25-L28` |
| `proxy-agent` | `8.0.3` | ESM (`type: module`) | `>=20` | `proxy-agent@8.0.3:package.json:L1-L15` |

The module-format and engine cells were read programmatically from each installed `package.json`; the citation points to the manifest rather than inferred repository documentation.

## Declared Minecraft Java Edition version support

Only NMP and Mineflayer publish an explicit supported/tested-version whitelist among the direct protocol-facing packages. The Prismarine data-model packages are version-parameterized libraries rather than standalone connection implementations; `socks` and `proxy-agent` have no Minecraft version concept. A dash below therefore means **no independent package-level Minecraft whitelist**, not “all versions are guaranteed.”

| Package | Verified supported/tested versions | Evidence |
|---|---|---|
| `minecraft-protocol@1.68.0` | Default `26.1`; supported: `1.7`, `1.8.8`, `1.9.4`, `1.10.2`, `1.11.2`, `1.12.2`, `1.13.2`, `1.14.4`, `1.15.2`, `1.16.5`, `1.17.1`, `1.18.2`, `1.19`, `1.19.2`, `1.19.3`, `1.19.4`, `1.20`, `1.20.1`, `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.8`, `1.21.9`, `1.21.11`, `26.1` | `minecraft-protocol@1.68.0:src/version.js:L3-L5` |
| `mineflayer@4.39.0` | Latest tested `26.1`; oldest tested `1.8.8`; tested: `1.8.8`, `1.9.4`, `1.10.2`, `1.11.2`, `1.12.2`, `1.13.2`, `1.14.4`, `1.15.2`, `1.16.5`, `1.17.1`, `1.18.2`, `1.19`, `1.19.2`, `1.19.3`, `1.19.4`, `1.20.1`, `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.8`, `1.21.9`, `1.21.11`, `26.1` | `mineflayer@4.39.0:lib/version.js:L1-L6` |
| `minecraft-data@3.119.0` | Data coverage is indexed by the PC keys in `minecraft-data/data/dataPaths.json`; this is data availability, not a connection-support guarantee. | `minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1-L30` |
| `prismarine-world@3.7.0`, `prismarine-chunk@1.41.0`, `prismarine-registry@1.12.0`, `prismarine-chat@1.13.0` | —; version behavior must be audited at each version-dependent constructor/call site in the domain reports. | Direct source audit delegated to reports 02, 03, and 06. |
| `mineflayer-pathfinder@2.4.5` | —; compatibility inherits the injected Mineflayer bot and its registry/version. | Direct source audit delegated to report 05. |
| `socks@2.8.11`, `proxy-agent@8.0.3` | Not applicable; transport packages. | Direct source audit delegated to report 07. |

## Version-selection constraint for all research

All source citations in subsequent reports must include the resolved package version above. Claims about versions other than this installed snapshot must cite versioned `minecraft-data` schemas, upstream version-tagged source, or an explicitly identified live issue/document. No protocol fact is established merely by package version presence in these lists.
