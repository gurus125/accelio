# vendor/

`xlsx-0.20.3.tgz` is SheetJS (the spreadsheet reader used by customer
import), copied here unchanged from https://cdn.sheetjs.com/xlsx-0.20.3/.

SheetJS stopped publishing fixed versions to npm (npm only has 0.18.5, which
has known security issues), and their CDN is blocked on some Indian
networks, so the file lives in the repo. `npm install` / `npm ci` then only
need the normal npm registry. Its sha512 is checked by `package-lock.json`.

To update: download the new `.tgz` from https://cdn.sheetjs.com, put it
here, run `npm install --save-exact ./vendor/xlsx-<version>.tgz`, and
delete the old file.

Licence: Apache-2.0 (SheetJS Community Edition).
