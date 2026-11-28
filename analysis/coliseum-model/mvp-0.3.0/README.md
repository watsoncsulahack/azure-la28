# MVP 0.3 evidence artifacts

The [release assessment](../evidence-iteration/mvp-0.3.0-release-assessment.md) explains the source-derived surface model, preserved reference geometry, executed checks and remaining limits.

- `source-inventory.json`: full native source URLs, acquisition/retrieval metadata, licensing, raw/derived hashes and transformation scope.
- `component-traceability.csv`: both representations and significant native processing parameters, including explicitly inferred choices and unobserved architecture.
- `reference-inventory/`: every generated reference mesh and code-literal inventory; original earlier audit artifacts are retained separately.
- `discrepancy-register.csv`: unresolved geometry, source definitions, masks, registration, configuration and next evidence needed.
- `artifact-checksums.json`: current viewer exports and report hashes.
- `reproducibility.json`: byte-identical regeneration of all six native assets/metadata directly from both LAZ files; includes processing tool versions.
- `source-package-check.json`: source ZIP checksum, CRC integrity and current runtime membership checks.
- `previews/`: captured desktop and mobile browser views for review.

`node apps/coliseum-mvp/scripts/build-release-report.mjs` refreshes the generated inventory, traceability, artifact hashes and app manifest after the checks. The discrepancy register and release assessment record engineering judgments. Physical acceptance remains **NOT_VALIDATED**; the original requirements are preserved.
