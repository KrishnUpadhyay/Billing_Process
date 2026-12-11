# માઁ મેજીક ગૃહ ઉદ્યોગ | Maa Majic Gruh Udyog — Local Desktop & Wi-Fi Billing App

100% offline-first, bilingual (**ગુજરાતી & English**) POS billing, inventory management, customer udhar ledger, and reporting application powered by **Electron + Express.js + SQLite (`better-sqlite3`) + React + TypeScript**.

- **Zero Cloud Dependency**: No internet, no Supabase, no `.env` required.
- **Permanent Local Database**: Stored in `C:\Users\<username>\AppData\Local\MAAMAJICBilling\data\billing.db` (outside the app installation directory) with SQLite WAL mode and foreign keys enabled.
- **Automatic Daily Backups**: Verified `.db` backups created automatically once per day, plus manual backups to any drive or USB stick.
- **Mobile Wi-Fi Access**: Connect Android/iPhone on the same local Wi-Fi using the QR code and LAN URL in **Business Settings** (requires local username & password).

## Development

```bash
npm install
npm run dev
```

## Run Tests & Build

```bash
npm test
npm run build
```

## Build Windows Installer (.exe)

```bash
node scripts/make-icon.mjs
npm run electron:build
```

The NSIS `.exe` installer will be generated in `release/`.
