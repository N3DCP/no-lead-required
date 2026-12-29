# Contributing to No Lead Required

Thank you for helping. The most useful thing you can do is **use the worksheet and say what happened**. You do not need to write code.

Most of the code here is written with AI, and small fixes are quick to make that way. What AI cannot do is hold a phone, listen to a screen reader the way a daily user does, or hand in real homework. That is where people are needed.

## Where people are needed

- **Screen readers.** NVDA or JAWS on Windows, VoiceOver on a Mac, iPhone, or iPad, and TalkBack on Android. Is the spoken math clear enough to do homework with? Is anything read twice, or not at all?
- **Other ways of typing and pointing.** Switch control, voice control, eye tracking, head pointers, typing with one hand, or a tremor. What is tiring, slow, or easy to hit by mistake?
- **Real phones and tablets.** A shrunken browser window is not the same as a thumb on glass. Try it upright and sideways.
- **Real coursework.** Do an actual assignment, including one on a PDF from a class. Scanned and unusual PDFs are the most useful. What could you not type? Would a professor accept the printed result?
- **Real email apps and printers.** Email PDF hands a file to another app, and that can only be checked on a real device.
- **A real Stream Deck,** with the profiles in the `stream-deck` folder.
- **Judgment.** What is confusing the first time? What math is missing for your class?

## How to report what you found

1. Open https://noleadrequired.com. There is nothing to install and no account.
2. Try one thing from the list. Ten minutes is plenty.
3. Open an issue with the [Test report](https://github.com/N3DCP/no-lead-required/issues/new?template=test_report.md) template. "It all worked on my iPhone" is useful too.

Please do not attach work with your name or a class's private material on it.

You do not need to find the cause or suggest a fix. Issues labeled [`help wanted`](https://github.com/N3DCP/no-lead-required/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) are waiting for a person.

## If you do want to change code

Please open an issue first, so you do not spend time on something that is already being fixed. The best code contributions need something hard to get otherwise: a device, an assistive technology you use, or knowledge of how math should be read aloud or laid out.

### Set up

1. Fork the repository and clone your fork, or clone this repository if you already have access.
2. There is no package install and no build step. The app is static HTML, CSS, and JavaScript.
3. From the repository folder, start a local server:

```bash
python3 -m http.server
```

4. Open http://localhost:8000

Keep `index.html` and the `vendor/` folder together. MathLive, PDF.js, and html2canvas are already in `vendor/`, so the page does not need the internet to load them.

A service worker caches the site after the first open through http or https. If you change a cached file, bump the `CACHE` name in `sw.js` so browsers drop the old offline copy.

The app must keep working offline. Do not add a build step, a bundler, or a required network call.

### How to test a change

There is no automated test suite yet. Test in a real browser.

After any change, check:

- Type a math line, press Enter for a new line, then refresh. The work should still be there.
- Undo and Redo.
- Print / PDF.
- Open a PDF, add an answer, move it, and refresh. The answer should still be on the page.
- Draw a graph from a typed line, including a fraction such as `y = (1/2)x`.
- If you changed saving or backups: Worksheets, Download backup file, then restore that file.

#### Keyboard only

Unplug the mouse, or just leave it unused.

- Tab through the title, name, class, math lines, graphs, and toolbar.
- Open Symbols with the button or F2. Use the arrow keys and Enter.
- Open the math keyboard, Tab to the keys, move with the arrow keys, insert with Enter, and leave with Shift+Tab or Escape.
- Open a PDF and answer it with Page Down, Enter, Tab, and Alt plus the arrow keys.
- Open each dialog, move through it with Tab, and close it. Focus should return to the control that opened it.

#### Screen reader

If you can, test with NVDA on Windows or VoiceOver on a Mac or iPhone. Orca on Linux is also useful.

- A math line should have a name such as "Math line 1 of 2", plus the spoken math.
- Status messages, such as a new line or a closed keyboard, should be spoken once.
- Dialogs should have a name, and the rest of the page should stay out of the way while a dialog is open.
- PDF pages should be reachable, and the page text should be readable.

Say which browser and screen reader you used in the pull request.

### Coding style

Match the code that is already here:

- Plain JavaScript in classic script files. `script.js` and the other app files share globals such as `KEY`, `announce`, and `window.pdfApi`.
- Comments explain why a choice exists, especially for accessibility, saving, and offline use.
- Keep functions small and names short, in the same voice as the surrounding file.
- User-facing text is plain and specific.
- Do not edit files in `vendor/` unless you are updating a vendored library on purpose, with its license kept beside it.
- Do not add analytics, accounts, or a server that stores student work.
- If a change affects files listed in `sw.js`, update that cache list and the `CACHE` name.

### Accessibility checklist for every pull request

Copy this into the pull request and check each item that applies:

- [ ] The change can be used with the keyboard only.
- [ ] Focus is visible, and it is not lost after a dialog, graph, or PDF action.
- [ ] New controls have a clear name for a screen reader.
- [ ] Status changes are announced, or an existing announcement still works.
- [ ] Color is not the only way to understand something. The High contrast theme still works if you touched colors.
- [ ] The phone layout still works, including More.
- [ ] The app still works offline after a refresh with the network off, when served over http or https.
- [ ] No new account, tracker, or required internet download was added.

### Open a pull request

1. Create a branch for the change.
2. Make the change and test it as above.
3. Open a pull request against `main`.
4. Fill in the pull request template, including the accessibility checklist.
5. Link the issue the change fixes, if there is one.

A maintainer will review the change. Please keep the pull request focused on one problem.

## License

By contributing, you agree that your change is offered under the same terms as [LICENSE](LICENSE).
