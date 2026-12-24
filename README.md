# No Lead Required

A continuous math worksheet for typing algebra and calculus work instead of handwriting it.
Created by Lucas Moeller with the assistance of generative AI.

**Try it:** https://n3dcp.github.io/no-lead-required/

<!-- Add screenshot.png to the repository, then remove this comment line and the closing one.
![A sample worksheet with typed math and a graph](screenshot.png)
-->

## Features
- Math typing with a custom Algebra and Calculus keyboard
- Symbols list for inserting the same math without a mouse or touch (Shortcuts stay available)
- Column addition, subtraction, multiplication and long division
- Graphs between your lines of work: several equations per graph, points, inequalities and systems
- Graph can use the current worksheet line, including fractions
- Type math on top of a PDF worksheet, with Undo/Redo for those answers
- Multiple saved worksheets, Undo/Redo and `.nlr` backup files
- Print to PDF, then draft an email in your own mail app or share the file
- Your own keyboard shortcuts (works with Stream Deck hotkeys)
- Screen reader names, keyboard access to the math keyboard, and phone layouts, including a More list for Print and Email

## Install as an app
Open the live site in Chrome or Edge and choose Install (the icon in the address bar or in the menu).

## Using it
- **New line:** press Enter.
- **Symbols:** open Symbols, or press F2 on a math line, then use the arrow keys and Enter.
- **Math keyboard:** open Math keyboard. While it is open, Tab from a math line moves to the keys. Use the arrow keys and Enter to insert a symbol. Shift+Tab returns to the line. Escape closes the keyboard.
- **Screen reader:** each math line is named, such as "Math line 1 of 2". Text announces whether the line is in text mode or math mode. Status messages speak new lines, Undo, graphs, and PDF opening.
- **Graph:** put each equation on its own line in the Graph window. The current line is offered when Graph opens. Fractions such as `y = (1/2)x` work. Add another graph any time.
- **PDF:** choose Open PDF, click where you want to answer, then Print / PDF. Undo and Redo cover PDF answers.
- **Backups:** Worksheets, then Download backup file. The PDF file itself is not in the backup.

## Running it
Keep `index.html`, `styles.css`, `script.js`, `pdf-worksheet.js` and `shortcuts.js` in the same folder and open `index.html`.
An internet connection is needed the first time, to load MathLive and PDF.js.

### Offline use
On the hosted (https) version: open the site online and reload once. Math fonts and the PDF
font files are saved with the rest of the app. After that it works without internet in that browser.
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
- The PDF file itself is not stored in the browser or in backup files. Reopen the same PDF to see saved answers.
- Offline use works only on the hosted (https) site.
- Sending email is not automatic: you attach the PDF yourself.

## Contributing
Open an issue describing the problem or idea, then send a pull request.
Test in a real browser, including saving after a refresh, Undo and printing.

Help is especially wanted with:
- Screen reader testing on NVDA and VoiceOver
- Phone and tablet testing

## Credits
Math input by [MathLive](https://github.com/arnog/mathlive) (MIT License).
PDF display by [PDF.js](https://github.com/mozilla/pdf.js) (Apache License 2.0).

## License
Free to use, edit and share. Selling it or charging for access is not allowed.
Voluntary donations to the author are welcome if offered. See [LICENSE](LICENSE).
