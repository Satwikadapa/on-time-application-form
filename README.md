# On Time - Application Form

A single-page application form for a recruitment office. Fill an application, save it on the
computer, print it on A4, and optionally keep every record in sync with a Google Sheet.

No build step and no server: open `index.html` in Chrome.

## What it does

- **Application form** with photo capture and a print layout that matches a paper form
  (print a filled form, or a blank one for handwriting).
- **Records tab**: search by name, mobile or application number, open, edit, delete, re-print.
- **Local storage**: records live in the browser (`localStorage`), with JSON backup and restore,
  so nothing is lost when the browser closes.
- **Google Sheet sync** (optional): every save goes to a Google Sheet through a Google Apps Script
  web app, one row per application, with an offline queue and edits coming back from the sheet.
- **Export**: Excel (`.xlsx`) or CSV for older software.

## Files

| File | Role |
|---|---|
| `index.html` | The whole UI: form, records, settings |
| `styles.css` | Screen and print styles |
| `app.js` | Form logic, records, storage, sync, print |
| `xlsx.js` | Small XLSX writer used by the Excel export |
| `apps-script/Code.gs` | The Google Apps Script backend (sheet writes, sync key, photo upload) |

## Connect a Google Sheet (optional)

1. Create a Google Sheet. Open **Extensions -> Apps Script** and paste `apps-script/Code.gs`.
2. Set `SPREADSHEET_ID` at the top of `Code.gs` to your sheet's id
   (the long id in `https://docs.google.com/spreadsheets/d/<ID>/edit`).
3. **Deploy -> New deployment -> Web app**, execute as *Me*, access *Anyone*. Copy the `/exec` URL.
4. In the Apps Script editor run `setupSyncKey()` once and copy the key it prints.
5. In the app open **Settings**, paste the web app URL, the sheet URL and the sync key, then press
   **Test connection**.

The sync key is never stored in the code. Anyone with the folder alone cannot read or write the sheet.

## Print

A4 paper, scale **100% (actual size)** so the printout lines up with the paper form.
