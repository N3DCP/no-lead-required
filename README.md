# No Lead Required

A free math worksheet for typing algebra and calculus work in the browser, instead of handwriting it.

Created by Lucas Moeller with the assistance of generative AI.

I built this so I could do my math coursework without handwriting.

**Try it:** https://noleadrequired.com

![A worksheet with a typed equation and the Algebra math keyboard open](docs/screenshots/worksheet-keyboard.png)

No Lead Required is for students who need to show math work on a computer: typed lines, a math keyboard, graphs, and answers on a PDF assignment. It runs in the browser, works offline after the first visit, needs no account, and keeps work on the device.

## Features

- Math typing with a custom Algebra and Calculus keyboard
- Symbols list for inserting the same math without a mouse or touch
- Column addition, subtraction, multiplication, and long division
- Graphs between typed lines of work, or on a PDF page: several equations per graph, points, inequalities, and systems
- Plot points on a grid by hand, then connect them with a solid or dotted line and shade a side
- Geometry figures for school homework: named points, segments, lines, rays, circles, angles, triangles, labels, measurements, and sine, cosine, and tangent in degrees
- Graph can use the current worksheet line, or the focused PDF answer, including fractions
- Type math on top of a PDF worksheet with a mouse, touch, or only a keyboard, with Undo/Redo for those answers and graphs
- Multiple saved worksheets, Undo/Redo, and `.nlr` backup files
- Print to PDF, then email the work from your own email app
- Your own keyboard shortcuts
- Optional Stream Deck profiles with the same tabs as the math keyboard, plus Graph, Plot points, Geometry, and trig keys
- Screen reader names, keyboard access to the math keyboard, and phone layouts, including a More list for Print and Email
- Appearance themes, including High contrast, plus background and worksheet colors

![The Worksheets dialog for opening, naming, and backing up saved worksheets](docs/screenshots/worksheets-dialog.png)

![A PDF worksheet with a typed answer, and Worksheets still on the toolbar](docs/screenshots/pdf-worksheet.png)

![Phone layout with New line, Undo, Redo, and More](docs/screenshots/phone-worksheet.png)

## Accessibility

This project treats accessibility as part of the product, not an extra:

- **Keyboard-only use.** Every tool can be reached without a mouse or touch, including the math keyboard, Symbols list, PDF answers, and graphs.
- **Screen reader announcements.** Math lines and PDF answers have names. Status messages go through one live region. Math is spoken as words, not as LaTeX source.
- **Works offline.** After the first online open, the installed app and a local server copy keep working with no internet.
- **No account.** There is no sign-in and no server that stores student work.
- **Data stays on the device.** Worksheets, PDF files, shortcuts, and settings are saved in the browser. Clearing browser data erases them, so download backups.

These still need checking by people who use them every day. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Install as an app

Open the live site in Chrome or Edge and choose Install (the icon in the address bar or in the menu).
After that first online open, the installed desktop app works without internet, including math typing, graphs, and PDF worksheets.

## Using it

- **New line:** press Enter. While a PDF is open, New line and Enter add an answer box on that PDF, clear of the answers and graphs already on the page. If a page has no room left, the worksheet says so.
- **Symbols:** open Symbols, or press F2 on a math line, then use the arrow keys and Enter.
- **Math keyboard:** on a tablet or desktop, the math keyboard starts open. On a phone, including a phone held sideways, it stays closed until you open Math keyboard. The same button closes it. While it is open, Tab from a math line moves to the keys. Use the arrow keys and Enter to insert a symbol. Shift+Tab returns to the line. Escape closes the keyboard. On a phone held sideways, the keyboard leaves the current line and the bar above it on screen. Extra key rows scroll, and the keys stay large.
- **Spoken math:** a screen reader reads math as words. Longer fractions, roots and powers say where they end, so (x+1)/2 is "the fraction X plus 1 over 2. End fraction" and x + 1/2 is "X plus half". While you type, the line is not read again on each key. Move the cursor to hear it with the new math.
- **Screen reader:** each math line is named, such as "Math line 1 of 2", and includes the spoken math. Text announces whether the line is in text mode or math mode. Enter speaks the new line. Tab reaches New line, a graph's Plot points button, Connect, Line, Shading, Geometry, and Remove. Opening or closing the math keyboard is announced. A geometry figure is named with its points, drawings, measurements, and trig results.
- **Graph:** put each equation on its own line in the Graph window. The current line is offered when Graph opens. Fractions such as `y = (1/2)x` work, and so does `2x + 1 = y`. Add another graph any time. While a PDF is open, Graph stays available, including in More on a phone. Focus an answer, then Graph. The graph is drawn on that PDF page. Drag it, or use Alt and the arrow keys, to move it. Remove graph takes it off the page. Backspace or Delete does the same while the graph is selected.
- **Plot points:** in the Graph window, choose Plot points. A blank grid opens with nothing to type. Click or tap the grid to place a point. With the keyboard, arrow keys move the marker and Enter places the point. The points stay separate until Connect is pressed. Connect draws the line through them. Once they are connected, Line switches between solid and dotted, and Shading goes from none to above to below. A vertical line uses right and left. Shading a straight line extends it to the edges of the grid and shades that whole side. Points that are not in a straight line are shaded only between the leftmost and rightmost points. A path that doubles back has no clear above or below, so it is not shaded, and the graph says so. Backspace removes the last point. Done or Escape leaves plotting. On a PDF, Connect, Line, and Shading show while plotting, and on a phone the grid fills the page width until Done. Choose Done before moving the graph. Draw graph still draws an equation the same way as before.
- **Geometry:** in the Graph window, choose Geometry. A blank grid opens, the same way Plot points does. Point places a named point, starting with A. Segment, Line, Ray, Circle, Angle, and Triangle use those points. Choose the tool, then choose the points on the grid. With the keyboard, arrow keys move the marker and Enter chooses the point under it. Name and Label change the selected point. Measure shows a length, or an angle in degrees. Trig shows sine, cosine, and tangent for an angle, or for a right triangle, using degrees. Equation graphs still use radians. The figure is named for a screen reader, and each step is announced. Done or Escape leaves drawing. The figure saves, prints, and emails with the worksheet, including on a PDF, and a backup keeps it.
- **PDF:** choose Open PDF, click where you want to answer, then Print / PDF. A PDF is a worksheet in PDF format, with the same tools as a typed worksheet. The header stays, so name, class, date, and the PDF name can still be set. New line adds an answer. Clear removes that PDF's answers and graphs, and Undo can bring them back. Copy copies the PDF answers. Undo and Redo cover PDF answers and graphs. Worksheets stays available while it is open, including in More on a phone. The PDF is listed with the other worksheets, and it can be opened again from Worksheets without choosing the file.
- **PDF with only a keyboard:** Tab to Open PDF and press Enter. If the math keyboard is open, press Escape first. Once the PDF is open, start typing. The first key adds an answer on the page on screen.

  | Key | What it does |
  | --- | --- |
  | Page Down, Page Up | Go to the next or previous page. A yellow outline shows the page. |
  | Enter, or start typing | On a page, adds an answer to the part on screen. In an answer, Enter adds another one below it, or in the next clear place. With a screen reader, use Enter on a page, because letters can be the screen reader's own commands. |
  | Up, Down, Space | On a page, scroll it. In an answer, Up and Down go to the answer before or after it, including on another page. |
  | Tab, Shift+Tab | Move through the pages, answers, graphs, and buttons. |
  | Alt and an arrow key | Move the selected answer or graph a little. Add Shift for a bigger step. |
  | Backspace or Delete | In an empty answer, or on a graph, removes it. To empty an answer first, press Ctrl+A (Command+A on a Mac), then Backspace. |

- **Email:** enter the professor's address and choose Email PDF. On Chrome, Edge, and Safari, your email app opens with the PDF attached. The address is copied so you can paste it. Other browsers save the PDF and open a draft.
- **Appearance:** theme, background color, and worksheet color.
- **Stream Deck (optional):** the worksheet, math keyboard, PDF answers, and shortcuts work with no Stream Deck installed and with no profile loaded. If you have a Stream Deck, you can load a profile from the `stream-deck` folder. The profiles are an optional download beside the app. The page does not install Stream Deck software, a plugin, or the profile.
  1. Download `stream-deck/No-Lead-Required-15-key.streamDeckProfile` for a 15-key Stream Deck, or `stream-deck/No-Lead-Required-XL.streamDeckProfile` for a Stream Deck XL.
  2. In the Stream Deck app, open Profiles, then Import, and choose that file. You can also double-click the file.
  3. Open the imported profile. The first page shows Graph, Plot points, Geometry, and the same tabs as the math keyboard: Algebra, Calculus, 123, abc, and Greek. Each later page keeps those tabs on the bottom row. On a 15-key Stream Deck, Tools opens the drawing keys, including Point, Segment, Line, Ray, Circle, Angle, Triangle, Measure, Trig, Name, and Label. A Stream Deck XL shows those drawing keys on the first page.
  4. Click a math line or a PDF answer, or go to a PDF page with Page Down, then press a key. The key types that symbol into the selected box, or into a new answer on that page. Graph opens the Graph window. Plot and Geom start a blank grid, the same way those buttons do. Draw graph uses the Graph window. Connect, Dotted, and Shade work on plotted points. The geometry keys choose a tool, and Trig shows sine, cosine, and tangent in degrees. Arrow keys, Enter, Backspace, Done, and Esc place points and finish, the same way they do while plotting or drawing. Leave the built-in shortcuts unchanged, because the profile sends those keys.
  If a tab has more keys than the deck, use Next and Prev on that tab. A regular keyboard and the on-screen math keyboard still work if the profile is not loaded. The Graph, Plot points, Geometry, and trig buttons still work with no Stream Deck.
- **Backups:** Worksheets, then Download backup file. The file includes a checksum, the PDF files that were opened, and their answers, graphs, and geometry figures. If a backup is damaged, restore keeps every worksheet, PDF file, PDF answer, PDF graph, shortcut, and setting that can still be read, and says what was skipped. Worksheets already saved stay. Restore puts those PDFs back and opens them with the saved answers and graphs. If a saved worksheet cannot be read, the previous good copy opens when there is one.

## Running it locally

This is a static site. There is no install step and no build step. Keep the worksheet files and the `vendor` folder together.

From the repository folder:

```bash
python3 -m http.server
```

Then open http://localhost:8000 in a browser.

MathLive, PDF.js, and html2canvas are stored in `vendor/`, so the page does not download them from the internet.

A downloaded copy can also be opened by double-clicking `index.html`. Keep the `vendor` folder beside it. Math typing and PDF worksheets then work with no internet. That file copy does not use the service worker.

### Offline use

On the hosted https site, in the installed desktop app, or in a copy opened through a local server, open the page once. The browser saves it. After that the worksheet, math typing, graphs, and PDF opening work with no internet.

To host it, turn on GitHub Pages in the repository settings.

## Your data

Work is saved only in your browser. Worksheet text stays in the browser's small saved storage. PDF files are stored separately because they are larger. Each save is read back to confirm it stuck, and the last good copy is kept. Clearing browser data erases it, so download backups. Backups include the PDF files and their answers, graphs, and geometry figures.

## Project structure

- `index.html`: page structure, dialogs, and toolbar
- `styles.css`: colors, layout, print, and phone styles
- `script.js`: math lines, keyboard, graphs, saving, worksheets, and backup restore
- `geometry.js`: school geometry figures, measurements, and degree trig on the same grid
- `pdf-worksheet.js`: typing and graphs on PDF pages
- `pdf-store.js`: PDF files saved in the browser
- `backup.js`: checksums and checks for backup files, including keeping readable parts of a damaged file
- `shortcuts.js`: custom key bindings and the Symbols list
- `email.js`: makes the PDF on this device and opens your email
- `sw.js`: offline cache for the site and the files in `vendor/`
- `manifest.json`: name and icons for installing the site as an app
- `CNAME`: custom domain for GitHub Pages
- `robots.txt` and `sitemap.xml`: tell search engines they may crawl the site
- `1aef02a70e8e8e99f89849a18400c5a3.txt`: IndexNow key file so Bing can be told when the site changes
- `favicon.ico`, `icon-192.png`, and `icon-512.png`: site and app icons
- `docs/screenshots/`: pictures used in this README
- `stream-deck/`: optional Stream Deck profiles. The website does not load these files.
- `tests/`: automated tests for the backup code, run with `node --test`. The website does not load these files.
- `vendor/mathlive/`: MathLive math fields, fonts, and key sounds
- `vendor/pdfjs/`: PDF.js, used to draw PDF worksheets
- `vendor/html2canvas/`: page drawing used when Email makes a PDF
- `LICENSE`: terms for using and sharing this project

## Known limits

- Opening the page by double-clicking `index.html` does not use the browser's saved offline copy. Keep the `vendor` folder beside the page.
- A plain email link cannot carry a file. Chrome, Edge, and Safari can hand the PDF to your email app. Browsers that cannot do that save the PDF, and you attach it to the draft.

## Contributing

The most useful help is testing by people: with a screen reader, a phone or tablet, switch or voice control, or a real assignment. You do not need to write code. Try the site, then send a [test report](https://github.com/N3DCP/no-lead-required/issues/new?template=test_report.md).

[CONTRIBUTING.md](CONTRIBUTING.md) lists what needs a person, and how to change code if you want to.

The app must keep working offline, with no build step.

## Credits

Math input by [MathLive](https://github.com/arnog/mathlive) (MIT License).
PDF display by [PDF.js](https://github.com/mozilla/pdf.js) (Apache License 2.0).
Email PDFs are drawn with [html2canvas](https://github.com/niklasvh/html2canvas) (MIT License).

## License

Free to use, edit, and share. Selling it or charging for access is not allowed.
Voluntary donations to the author are welcome if offered. See [LICENSE](LICENSE).

If you submit a change to this project, you agree that it is offered under that same license.
