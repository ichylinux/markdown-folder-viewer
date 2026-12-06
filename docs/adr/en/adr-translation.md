---
genre: "ADR translation"
slug: "adr-translation"
---

# ADR translation

## ADR-001 The canonical text is Japanese and English is a translation, with no note on the English files

- id: ADR-001
- status: accepted
- source: ドキュメント英語版の提供 D-002
- Background: With two language versions side by side, the body text alone no longer tells which one is canonical.
- Decision: The Japanese version is canonical and the English version is a translation. The English files carry no note stating that they are a translation.
- Reason: Whether a file is canonical is decided in the configuration file, not from a note in the body.
- Impact: The English body consists of translated text only. Canonical status can be determined only through the path that reads the configuration, so that responsibility sits with the skills that handle translation.

## ADR-002 The canonical language, translation language, and destination live in the project configuration

- id: ADR-002
- status: accepted
- source: ドキュメント英語版の提供 D-003
- Background: Fixing the language and the destination inside the skill means the combination cannot vary per project.
- Decision: Write the canonical language (ja), the translation language (en), and the translation destination (`docs/adr/en`) to `<repo>/.pistack/config`. ichy-setup writes the values for this project, and ichy-adr reads them and syncs the translations.
- Reason: Because ADR-001 decides canonical status in the configuration file, the canonical language lives in the same configuration.
- Impact: The language and the destination stay in the project repository, and the skills only read the values. The configuration is expressed by three keys (canonical language / translation language / destination).
