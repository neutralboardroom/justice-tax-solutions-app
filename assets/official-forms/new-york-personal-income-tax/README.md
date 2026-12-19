# New York official-form source registry

This directory registers current 2025 New York State and New York City official form sources used by the Justice Tax Solutions free-service roadmap.

A source URL in `manifest.json` does **not** mean the PDF has been captured, mapped, calculated, visually reviewed, professionally validated, or released. Entries remain `captured: false` until the synchronization utility successfully retrieves a PDF from an approved official domain, validates its PDF signature, records the final URL, size, and SHA-256 checksum, and writes it atomically.

Run a source/manifest validation without network access:

```bash
npm run ny:forms:sync:dry-run
```

Capture registered official PDFs in an environment with outbound HTTPS access:

```bash
npm run ny:forms:sync
```

After capture, each form still follows the Green/Yellow/Red release ladder. Preparation is not filing, and no form becomes a live self-service return merely because the source PDF is present.
