# Application localization

Peripheral Hub ships its interface translations inside the application. No network request or third-party translation service is required at runtime.

## Included languages

- Russian (ru) — default
- English (en)
- Ukrainian (uk)
- Polish (pl)
- German (de)
- French (fr)
- Spanish (es)
- Portuguese (pt)
- Simplified Chinese (zh-CN)
- Japanese (ja)
- Korean (ko)
- Turkish (tr)
- Arabic (ar)
- Hindi (hi)
- Indonesian (id)

## Preference behaviour

The language selection is stored locally under the peripheral-hub.language preference key. The interface changes immediately and remembers the selection on the same computer. Russian is used when no valid preference is available.

## Adding a language or correcting a translation

1. Add the locale code and native display name to LANGUAGES in src/i18n.ts.
2. Add a translation row in ROWS using the same key order as KEYS.
3. Run npm run build and review the UI at the narrowest supported window size.
4. Include the catalog change in the next application update.

Missing dictionary entries fall back to English. Keep product names, USB identifiers, protocol names and raw device-provided strings unchanged. Do not fetch translation content from remote servers at runtime.
