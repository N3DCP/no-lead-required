# Stream Deck profiles

These profiles are optional. No Lead Required works with no Stream Deck, no plugin, and no profile loaded. The website does not install Stream Deck software.

The profiles match the on-screen math keyboard tabs: Algebra, Calculus, 123, abc, and Greek. Each key shows a math symbol. Pressing it types that symbol into the selected math line or PDF answer.

## Load a profile

1. Download `No-Lead-Required-15-key.streamDeckProfile` for a 15-key Stream Deck, or `No-Lead-Required-XL.streamDeckProfile` for a Stream Deck XL.
2. In the Stream Deck app, open the profile menu, choose Import, and select the file. Double-clicking the file also imports it.
3. Select the imported profile.
4. Open the worksheet, click a math line or PDF answer, and press a key.

The first page shows the five tabs. Each tab page keeps those tabs on the bottom row. If a tab has more keys than fit, use Next and Prev.

The keys send the same typing and shortcuts the worksheet already accepts. Leave the built-in shortcuts in place.

To rebuild the profiles after a keyboard change, run `python3 stream-deck/build-profiles.py`. That script is only for making the download files. The page does not run it.
