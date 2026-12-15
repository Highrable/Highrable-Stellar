# Fonts

These fonts ship with the app, so `next build` doesn't fetch them from Google Fonts. A build that
did failed in CI: Google sometimes returns font links that Turbopack can't resolve.

Both files come from the official sources in [google/fonts](https://github.com/google/fonts), reduced
to the Latin and Latin Extended characters the app used to request from Google:

- `PlusJakartaSans-Variable.woff2`: `ofl/plusjakartasans/PlusJakartaSans[wght].ttf`, the full
  200–800 weight range. Licence: `PlusJakartaSans-OFL.txt`.
- `JetBrainsMono-Regular.woff2`: `ofl/jetbrainsmono/JetBrainsMono[wght].ttf`, fixed at weight 400
  and Latin only. Licence: `JetBrainsMono-OFL.txt`.

To rebuild them (with `pip install fonttools brotli`):

```sh
pyftsubset "PlusJakartaSans[wght].ttf" --unicodes="<latin and latin-ext ranges>" \
  --layout-features='*' --flavor=woff2 --output-file=PlusJakartaSans-Variable.woff2
fonttools varLib.instancer "JetBrainsMono[wght].ttf" wght=400 -o jbm-400.ttf
pyftsubset jbm-400.ttf --unicodes="<latin ranges>" --layout-features='*' --flavor=woff2 \
  --output-file=JetBrainsMono-Regular.woff2
```
