# SIA PRINTBANK 001 — durable printed editions

Extends SIA Linkbank 001 and its existing /p/?id= route without changing legacy surprise packets. Source ancestry: SIA main 041c2ab682195a787a478b08f98ca211cab8f610; PostEmahh'n Living Deck 001 80b08f7a45f6957239582091536ea9528df7a1b7 (card identity/ordered composition boundary, design/fixture lineage only); HUMKIN existing p/ route. No card issuance authority inferred from a scan.

## Contract
One local selected artifact's SHA-256 and size define exact download bytes. Its stable asset ID is the first 128 bits of that digest; collisions refuse against full digest and metadata. A print serial is random, individually reserved and permanently bound to one exact artifact and edition. No person or recipient identity, tracking, or dynamic retarget to a different recording. An issued serial survives a migration and remains held, never reassigned, if withdrawn. Physical printing is a separate optional owner report. A new remix or revised package is a different content address. Hashes and append-only local receipts are not cryptographic signatures or a hostile-user authority store.

The old native Linkbank v0 validator, repoint and resolve functions build and validate the public projection. The browser consumes its exact native module mirror. New serial prefix dispatches to a separate public registry while old gifts still use their original registry file. A page with an unknown/held serial does not offer another artifact. Public downloads are same-host relative content-addressed locations. The publication staging adapter writes exact files into the selected path; it does not fetch or publish anything. A production backing store can later serve the path using R2/Fileport, but that adapter must independently verify exact bytes before admitting a new location. Domain ownership, renewal, backed-up ledger and content, and deployments are necessary for durable links; forever availability is not guaranteed. A hold can't recall previous copies or public CDN caches.

## Try locally
Node 22+, standard library. Use an authorized local file, not a remote media URL. The examples below use a harmless text file. Create a new private vault outside the public site. Never commit the vault or source media.

    node scripts/printbank.mjs /path/to/private-vault init https://humkin.abundent.org/p/
    node scripts/printbank.mjs /path/to/private-vault register /path/to/letter.txt other "A little letter" letter.txt
    node scripts/printbank.mjs /path/to/private-vault place ASSET_ID /path/to/letter.txt
    node scripts/printbank.mjs /path/to/private-vault reserve ASSET_ID "First edition / copy 1"
    node scripts/printbank.mjs /path/to/private-vault issue PRINT_ID --confirm
    node scripts/printbank.mjs /path/to/private-vault stage /path/to/new-release
    python3 -m http.server 8080 --bind 127.0.0.1 --directory /path/to/new-release

Open http://127.0.0.1:8080/p/?id=PRINT_ID. The preview is local, not live; HTTP on a non-loopback host is not accepted by this browser resolver. The staged release includes selected issued files only, public records without local filenames/paths, and old Linkbank gift entry. Reserve as many physical copies as needed; selected issue is the publication intent, not actual printing or deployment. Verify exact staged bytes and QR on actual target domain and two devices before distributing any physical card.

To move known bytes, use place ASSET_ID /path/to/same-file alternate "Moved content to new storage lane", then create a newly staged release. Same serial resolves to the new location with matching hash/size. To withdraw future resolution, hold ASSET_ID "reason" then stage; old serial shows held. Explicit reactivate is separate. Do not use direct time-limited signed share links on printed cards. Only private local-file selection is supported; no external fetch or automated upload. This local vault is a trusted single-writer implementation; keep backup and don't share private vault records.

A tiny printable alignment proof can be rendered from a private JSON proof sheet with schema sia/print-proof-sheet/v1, base, and ten card objects with id, title, family, duration (plus optional local asset reference). The renderer uses original SIA packet_url and ReportLab QR encoder. All cards are individually watermarked NOT LIVE. Geometry assumes 2×5 portrait US Letter, 3.5 × 2 inch cards with no gaps. Print on plain paper at actual size first and compare to your perforations. Physical QR scan isn't asserted by software geometry.

    python3 scripts/print-cards.py my-proof.json my-proof.pdf --receipt my-proof-receipt.json

Windows installers and ZIPs, PDFs and EPUBs, MP3/WAV and text are supported by bounded local content staging (512 MiB per artifact); files are never executed by this registry. Large packages may need a separately verified object-provider route. Browser uses same-origin download attribute and shows hash/size, rather than downloading all bytes into memory to hash before display. Receiver can independently hash their downloaded file.

## Tests
    npm test
    node --test tests/printbank.test.mjs tests/linkbank.test.mjs

Tests include actual independent local HTTP bytes fetched from a controlled loopback server before and after migration and after deleting the source vault, not a mock redirect; reserved/unissued IDs stay private; unknown/held, tampering, different bytes, and duplicate identity refuse; legacy registry unaffected. The production host has not been deployed or checked. No private or song bytes included in source change.

## Release handoff
Deploy only one reviewed, durable public registry as owner authority. SIA owns the format; HUMKIN mirrors the pure resolver and native validator into its existing /p/ route, preserving legacy relative registry fetch. The full staged payload includes root print-registry.json and printstore/... objects. Do not replace older releases with an empty registry. Once serials are issued, maintain their exact binding and tombstones. Source changes, actual media publication, and host deployment are distinct actions. Nothing is deployed by this source change.
