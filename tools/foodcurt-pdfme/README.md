# FoodCurt pdfme assets

The app serves `public/foodcurt-pdfme/designer.js`; Windows printing loads `tools/foodcurt-pdfme/render.cjs`. These are separate bundles: opening or saving a design does not call the Windows print helper.

## Rebuild

Use a separate build workspace with `@pdfme/ui`, `@pdfme/common`, `@pdfme/generator`, and `@pdfme/schemas` all pinned to `5.5.10`, plus `esbuild`. Make those dependencies resolvable from the entry points (for example, set `NODE_PATH` to the build workspace's `node_modules`). From the application root, run esbuild with the following arguments:

```sh
esbuild tools/foodcurt-pdfme/designer.ts --bundle --platform=browser --target=es2022 --loader:.ttf=binary --minify --outfile=public/foodcurt-pdfme/designer.js
esbuild tools/foodcurt-pdfme/render.ts --bundle --platform=node --target=es2022 --loader:.ttf=binary --minify --outfile=tools/foodcurt-pdfme/render.cjs
```

Keep `--target=es2022` for both bundles: it prevents the font binary from being compiled into a call to `Uint8Array.fromBase64`, which was unavailable in the validation runtime. The app's TypeScript build does not compile these two entry points; validate the bundles separately.

For split tables, bind a Table named `itemsTable` with three columns in the order stall, item, quantity. Place a dynamic total below the designed table, not inside its bounds. Test each design with a short receipt and with enough rows to create more than one page before enabling its rule. A generated PDF is not a Windows driver or physical printer test.
