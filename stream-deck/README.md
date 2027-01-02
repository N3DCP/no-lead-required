# Stream Deck profiles

These profiles are optional. No Lead Required works with no Stream Deck, no plugin, and no profile loaded. The website does not install Stream Deck software.

The profiles match the on-screen math keyboard tabs: Algebra, Calculus, 123, abc, and Greek. Each math key shows a symbol. Pressing it types that symbol into the selected math line or PDF answer.

The opening page also has Graph, Plot, Geom, and Draw. A 15-key Stream Deck uses Tools for the drawing keys. A Stream Deck XL shows those drawing keys on the opening page. Plot keys are Connect, Dotted, and Shade. Geometry keys are Point, Seg, Line, Ray, Circ, Angle, Tri, Meas, Trig, Name, Label, and Apply. Arrow keys, Enter, Backspace, Done, and Esc place points and finish drawing. Trig shows sine, cosine, and tangent in degrees.

## Load a profile

1. Download `No-Lead-Required-15-key.streamDeckProfile` for a 15-key Stream Deck, or `No-Lead-Required-XL.streamDeckProfile` for a Stream Deck XL.
2. In the Stream Deck app, open the profile menu, choose Import, and select the file. Double-clicking the file also imports it.
3. Select the imported profile.
4. Open the worksheet, click a math line or PDF answer, and press a key.

The first page shows Graph, Plot, Geom, Draw, and the five tabs. Each later page keeps those tabs on the bottom row. If a tab has more keys than fit, use Next and Prev. On a 15-key Stream Deck, Tools has Next and Prev for the drawing keys.

The keys send the same typing and shortcuts the worksheet already accepts. Leave the built-in shortcuts in place. The Graph, Plot points, Geometry, and trig buttons still work if the profile is not loaded.

To rebuild the profiles after a keyboard or drawing-key change, run `python3 stream-deck/build-profiles.py`. That script is only for making the download files. The page does not run it.
