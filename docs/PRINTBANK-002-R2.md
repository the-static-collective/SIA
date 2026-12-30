# PRINTBANK 002 — published HUMKIN R2 editions

A reserved print serial still belongs to one exact artifact. The optional R2
location uses only `r2-public/<track UUID>/<sha256>.mp3`; its sole public URL is
the existing HUMKIN media domain and content-addressed tracks key. No signed
links, external redirects or arbitrary URLs. Only song MP3s may use it.

`Vault.placeR2` compares an authorized local source SHA-256 and size with an
enabled, previously published owner catalog row, then matches a recent
HTTP HEAD receipt for the exact key, content type, byte length and local MD5
against the R2 object's ETag. The receipt is operator-supplied evidence, not an
authenticated HEAD fetch by the vault. The adapter does not download remote
audio, upload files or alter the catalog. The original file is kept in the
private vault; only its public projection is deployed. HEAD corroborates
identity; a full SHA-256 check of independently received bytes is separate.

The static adapter stages ordinary content locally, verifies original bytes
for R2 editions but does not duplicate them in the static release. A R2 link
opens the original audio for listening or the browser's Save/Download option.
Because cross-origin download attributes and CORS are not reliable, the page
does not promise a forced one-click download. A later owner-controlled
download endpoint can supply that without changing any issued address.

No production records are included in SIA. The selected host owns its
publication projection. Existing v1 local placements and Hold behavior remain.
