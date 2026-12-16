# CDN security review

The browser loads seven version-pinned npm packages from jsDelivr. The normal zero-dependency application audit does not cover these remote assets.

The CI job inventories exact URLs from source, queries OSV for those package versions, and separately resolves the same packages in a temporary npm directory (lockfile only, no install scripts). Reports are retained as artifacts. A failed lookup is a blocked security check, not a pass. The npm dependency tree is a conservative approximation, not proof of the exact contents of prebuilt browser bundles. Model downloads, fonts and external BookDrop service are separate trust boundaries. No real user files are involved.

Release requires reviewing actual findings and browser regression after any version change. This is not a guarantee against supply-chain compromise or a trademark clearance. Existing Pages URL stays unchanged.
