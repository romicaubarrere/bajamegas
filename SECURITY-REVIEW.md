# CDN security review

The browser loads seven version-pinned npm packages from jsDelivr. The normal zero-dependency application audit does not cover these remote assets.

The CI job inventories exact URLs from source, queries OSV for those package versions, and separately resolves the same packages in a temporary npm directory (lockfile only, no install scripts). Reports are retained as artifacts. A failed lookup is a blocked security check, not a pass. The npm dependency tree is a conservative approximation, not proof of the exact contents of prebuilt browser bundles. Model downloads, fonts and external BookDrop service are separate trust boundaries. No real user files are involved.

Release requires reviewing actual findings and browser regression after any version change. This is not a guarantee against supply-chain compromise or a trademark clearance. Existing Pages URL stays unchanged.

## Migration evidence
CI 49861664904: exact OSV 7/7 clear; npm tree five high affected packages. Candidate CI 49862167303 job 153649618925: @huggingface/transformers 4.3.2, zero npm audit findings; real synthetic speech, OCR, video compression, PDF split and eight responsive/theme checks passed. Artifact 17029627149. Applied exact candidate runtime import and q8 WASM options, updated permanent inventory and audit. Final applied-commit regression pending.
