# Paperpack

A package manager for academic citations. Treat your bibliography like
software: versioned, validated, shareable.

## Status

Pre-alpha. The first shipped utility is **manifest validation** — every other
command will be built on top of it.

## The `paperpack.json` manifest

Every pack is described by a `paperpack.json` at its root. The minimal valid
manifest is just three fields:

```json
{
  "name": "@moment/solid-electrolytes",
  "version": "0.1.0",
  "citations": [
    {
      "key": "banerjee2020",
      "doi": "10.1021/acs.chemmater.9b04449"
    }
  ]
}
```

A richer manifest can also declare authors, license, keywords, dependencies on
other packs, and per-citation metadata:

```json
{
  "name": "@moment/lithium-batteries",
  "version": "1.4.2-beta.1",
  "description": "Foundational citations for lithium-ion battery research.",
  "license": "CC-BY-4.0",
  "authors": [
    "Aisha Patel",
    { "name": "Ben Blaiszik", "orcid": "0000-0001-5934-7525" }
  ],
  "citations": [
    {
      "key": "goodenough1980",
      "doi": "10.1016/0025-5408(80)90012-4",
      "title": "Li_xCoO_2: a new cathode material",
      "year": 1980
    }
  ],
  "dependencies": {
    "@moment/electrochemistry-core": "^0.3.0"
  }
}
```

### Validation rules

| Field            | Rule |
|------------------|------|
| `name`           | required; lowercase; optional `@scope/`; characters in `[a-z0-9._-]` |
| `version`        | required; SemVer (`major.minor.patch[-pre][+build]`) |
| `citations[].key`| required; must start with a letter; characters in `[A-Za-z0-9._:-]` |
| `citations[].doi`| optional; must match `10.XXXX/suffix` |
| `dependencies`   | optional; map of pack-name → SemVer range |
| extras           | unknown top-level fields are rejected |

Duplicate citation keys across the `citations` array are rejected with an
error pointing at every offending index.

## Library use

```ts
import { loadManifest, ManifestError } from 'paperpack/manifest';

try {
  const { manifest } = await loadManifest('./paperpack.json');
  console.log(manifest.name, manifest.version);
} catch (err) {
  if (err instanceof ManifestError) {
    for (const issue of err.issues) {
      console.error(`${issue.path}: ${issue.message}`);
    }
  }
}
```

`parseManifest(jsonString)` and `validateManifest(object)` are also exported
for callers that already have the data in memory.

## Development

```bash
npm install
npm test          # runs vitest
npm test -- manifest   # only the manifest suite
npm run build
```
