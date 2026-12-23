# No Lead Required

A continuous math worksheet for typing algebra and calculus work instead of handwriting it.
Created by Lucas Moeller with the assistance of generative AI.

**Try it:** https://YOUR-USERNAME.github.io/no-lead-required/

<!-- Add screenshot.png to the repository, then remove this comment line and the closing one.
![A sample worksheet with typed math and a graph](screenshot.png)
-->

## Features
- Math typing with a custom Algebra and Calculus keyboard
- Column addition, subtraction and multiplication
- Graphs: equations, points, inequalities and systems
- Multiple saved worksheets, Undo/Redo and backup files
- Type math on top of a PDF worksheet
- Your own keyboard shortcuts for math symbols
- Print to PDF, email draft, custom colors

## Running it
Keep `index.html`, `styles.css`, `script.js`, `pdf-worksheet.js` and `shortcuts.js` in the same folder and open `index.html`.
An internet connection is needed the first time, to load MathLive and PDF.js.

### Offline use
On the hosted (https) version: open the site online, reload once, then use the math keyboard
and open a PDF once. After that it works without internet in that browser.
Opening `index.html` straight from your computer still needs internet.
To host it, turn on GitHub Pages in the repository settings.

## Your data
Work is saved only in your browser. Clearing browser data erases it, so download backups.

## Files
- `index.html`: page structure
- `styles.css`: colors and layout
- `script.js`: lines, keyboard, graphs, saving
- `pdf-worksheet.js`: typing on PDFs
- `shortcuts.js`: custom key bindings
- `sw.js`: offline support

## Known limits
- Answers typed on a PDF are not covered by Undo or backup files.
- The math keyboard is hard or impossible to use without a mouse or touch.
- Screen reader support has not been tested.
- Custom shortcuts are not included in backup files.
- Offline use works only on the hosted (https) site.
- Sending email is not automatic: you attach the PDF yourself.

## Contributing
Open an issue describing the problem or idea, then send a pull request.
Test in a real browser, including saving after a refresh, Undo and printing.

Help is especially wanted with:
- Screen reader testing (NVDA, VoiceOver)
- Keyboard-only access to the math symbols
- Phone and tablet testing

## Credits
Math input by [MathLive](https://github.com/arnog/mathlive) (MIT License).
PDF display by [PDF.js](https://github.com/mozilla/pdf.js) (Apache License 2.0).

## License
Free to use, edit and share. Selling it or charging for access is not allowed.
Voluntary donations to the author are welcome if offered. See [LICENSE](LICENSE).
