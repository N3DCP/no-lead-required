#!/usr/bin/env python3
"""Build optional Stream Deck profiles that match the on-screen math keyboard tabs.

The website does not load these files. Running this script only regenerates the
downloadable .streamDeckProfile archives in this folder.

The opening page also has Graph, Plot points, Geometry, and the drawing keys.
Those keys send the Ctrl+Alt+Shift shortcuts the worksheet already accepts.
"""
from __future__ import annotations

import json
import uuid
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
NS = uuid.UUID("8f3c1d2a-6b47-4e90-9c11-2a7e5d84b0f1")
FONT_MATH = "/usr/share/fonts/truetype/noto/NotoSansMath-Regular.ttf"
FONT_UI = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
ICON = 144
# Noto Sans Math draws the math symbols. DejaVu Sans draws labels whose
# characters that font does not contain, such as ⁿ, ², ⌫, and ␣.
MATH_CMAP = None
UI_CMAP = None

# Same tab names the on-screen keyboard shows: Algebra, Calculus, 123, abc, Greek.
# Each key is (icon text, action). Actions are typed text, a named shortcut, or a device key.
TABS = {
    "Algebra": [
        ("a/b", "hotkey:Alt+F"), ("√x", "hotkey:Alt+R"), ("ⁿ√x", "hotkey:Ctrl+Alt+N"),
        ("xⁿ", "hotkey:Alt+P"), ("(x)", "hotkey:Ctrl+Alt+O"), ("|x|", "hotkey:Ctrl+Alt+A"),
        ("x", "text:x"), ("y", "text:y"), ("=", "text:="), ("≠", "hotkey:Alt+N"),
        ("≤", "hotkey:Alt+L"), ("≥", "hotkey:Alt+G"), ("±", "hotkey:Ctrl+Alt+M"),
        ("⇒", "hotkey:Ctrl+Alt+J"), ("log_b", "hotkey:Ctrl+Alt+B"), ("ln", "hotkey:Ctrl+Alt+K"),
        ("e", "text:e"), ("π", "text:π"), ("{=", "hotkey:Ctrl+Alt+E"),
        ("[+]", "hotkey:Ctrl+Alt+1"), ("[−]", "hotkey:Ctrl+Alt+2"), ("[×]", "hotkey:Ctrl+Alt+3"),
        ("÷)", "hotkey:Ctrl+Alt+4"), ("+row", "hotkey:Ctrl+Alt+5"),
        ("⌫", "key:Backspace"), ("↵", "key:Enter"),
    ],
    "Calculus": [
        ("∫", "hotkey:Alt+I"), ("∫ab", "hotkey:Ctrl+Alt+D"), ("∑", "hotkey:Alt+S"),
        ("lim", "hotkey:Ctrl+Alt+T"), ("d/dx", "hotkey:Alt+D"), ("∂/∂x", "hotkey:Ctrl+Alt+U"),
        ("|ab", "hotkey:Ctrl+Alt+V"), ("∞", "text:∞"), ("θ", "text:θ"),
        ("sin", "text:sin"), ("cos", "text:cos"), ("tan", "text:tan"), ("ln", "hotkey:Ctrl+Alt+K"),
        ("⌫", "key:Backspace"), ("↵", "key:Enter"),
    ],
    "123": [
        ("x", "text:x"), ("n", "text:n"), ("7", "text:7"), ("8", "text:8"), ("9", "text:9"),
        ("/", "text:/"), ("e", "text:e"), ("i", "hotkey:Ctrl+Alt+0"), ("π", "text:π"),
        ("<", "text:<"), (">", "text:>"), ("4", "text:4"), ("5", "text:5"), ("6", "text:6"),
        ("*", "text:*"), ("x²", "hotkey:Ctrl+Alt+6"), ("xⁿ", "hotkey:Alt+P"),
        ("√", "hotkey:Alt+R"), ("(", "text:("), (")", "text:)"), ("1", "text:1"),
        ("2", "text:2"), ("3", "text:3"), ("−", "text:-"), ("∫", "hotkey:Ctrl+Alt+8"),
        ("∀", "hotkey:Ctrl+Alt+9"), ("0", "text:0"), (".", "text:."), ("=", "text:="),
        ("+", "text:+"), ("←", "key:ArrowLeft"), ("→", "key:ArrowRight"),
        ("⌫", "key:Backspace"), ("↵", "key:Enter"),
    ],
    "abc": [
        *[(d, "text:" + d) for d in "1234567890"],
        *[(c, "text:" + c) for c in "qwertyuiopasdfghjklzxcvbnm"],
        *[(c, "text:" + c) for c in "QWERTYUIOPASDFGHJKLZXCVBNM"],
        ("−", "text:-"), ("+", "text:+"), ("=", "text:="), ("␣", "text: "),
        (",", "text:,"), (".", "text:."), ("←", "key:ArrowLeft"), ("→", "key:ArrowRight"),
        ("⌫", "key:Backspace"), ("↵", "key:Enter"),
    ],
    "Greek": [
        ("φ", "text:φ"), ("ς", "text:ς"), ("ε", "text:ε"), ("ρ", "text:ρ"), ("τ", "text:τ"),
        ("υ", "text:υ"), ("θ", "text:θ"), ("ι", "text:ι"), ("ο", "text:ο"), ("π", "text:π"),
        ("α", "text:α"), ("σ", "text:σ"), ("δ", "text:δ"), ("ϕ", "text:ϕ"), ("γ", "text:γ"),
        ("η", "text:η"), ("ξ", "text:ξ"), ("κ", "text:κ"), ("λ", "text:λ"),
        ("ζ", "text:ζ"), ("χ", "text:χ"), ("ψ", "text:ψ"), ("ω", "text:ω"), ("β", "text:β"),
        ("ν", "text:ν"), ("μ", "text:μ"),
        ("ϵ", "text:ϵ"), ("ϑ", "text:ϑ"), ("ϰ", "text:ϰ"), ("ϖ", "text:ϖ"), ("ϱ", "text:ϱ"),
        ("←", "key:ArrowLeft"), ("→", "key:ArrowRight"),
        ("⌫", "key:Backspace"), ("↵", "key:Enter"),
    ],
}

# Model codes from Elgato's Stream Deck HID docs:
# 15-key Mk.2 is 20GBA9901; Stream Deck XL is 20GAT9901.
DEVICES = {
    "15-key": {"model": "20GBA9901", "cols": 5, "rows": 3, "name": "No Lead Required 15-key"},
    "XL": {"model": "20GAT9901", "cols": 8, "rows": 4, "name": "No Lead Required XL"},
}

# Virtual-key codes used by Stream Deck hotkeys
VK = {
    **{chr(c): c for c in range(ord("A"), ord("Z") + 1)},
    **{str(d): 48 + d for d in range(10)},
    "Backspace": 8, "Enter": 13, "Escape": 27,
    "ArrowLeft": 37, "ArrowUp": 38, "ArrowRight": 39, "ArrowDown": 40,
}

# Graph, Plot points, Geometry, and trig. Actions are the keys the worksheet accepts.
# A 15-key deck keeps the start keys on the opening page and the drawing tools on later pages.
# A Stream Deck XL fits the same keys on the opening page.
START_15 = [
    ("Graph", "hotkey:Ctrl+Alt+Shift+G"), ("Plot", "hotkey:Ctrl+Alt+Shift+P"),
    ("Geom", "hotkey:Ctrl+Alt+Shift+E"), ("Draw", "hotkey:Ctrl+Alt+Shift+D"),
    ("Tools", "page:TOOLS"),
    ("←", "key:ArrowLeft"), ("→", "key:ArrowRight"), ("↑", "key:ArrowUp"),
    ("↓", "key:ArrowDown"), ("↵", "key:Enter"),
]
TOOLS_15 = [
    [
        ("Done", "hotkey:Ctrl+Alt+Shift+X"), ("Connect", "hotkey:Ctrl+Alt+Shift+C"),
        ("Dotted", "hotkey:Ctrl+Alt+Shift+L"), ("Shade", "hotkey:Ctrl+Alt+Shift+S"),
        ("Esc", "key:Escape"),
        ("Point", "hotkey:Ctrl+Alt+Shift+1"), ("Seg", "hotkey:Ctrl+Alt+Shift+2"),
        ("Line", "hotkey:Ctrl+Alt+Shift+3"), ("Ray", "hotkey:Ctrl+Alt+Shift+4"),
        ("Next", "page:NEXT"),
    ],
    [
        ("Circ", "hotkey:Ctrl+Alt+Shift+5"), ("Angle", "hotkey:Ctrl+Alt+Shift+6"),
        ("Tri", "hotkey:Ctrl+Alt+Shift+7"), ("Meas", "hotkey:Ctrl+Alt+Shift+8"),
        ("Trig", "hotkey:Ctrl+Alt+Shift+9"),
        ("Name", "hotkey:Ctrl+Alt+Shift+0"), ("Label", "hotkey:Ctrl+Alt+Shift+B"),
        ("Apply", "hotkey:Ctrl+Alt+Shift+A"), ("⌫", "key:Backspace"),
        ("Prev", "page:PREV"),
    ],
]
START_XL = [
    ("Graph", "hotkey:Ctrl+Alt+Shift+G"), ("Plot", "hotkey:Ctrl+Alt+Shift+P"),
    ("Geom", "hotkey:Ctrl+Alt+Shift+E"), ("Draw", "hotkey:Ctrl+Alt+Shift+D"),
    ("Done", "hotkey:Ctrl+Alt+Shift+X"), ("Connect", "hotkey:Ctrl+Alt+Shift+C"),
    ("Dotted", "hotkey:Ctrl+Alt+Shift+L"), ("Shade", "hotkey:Ctrl+Alt+Shift+S"),
    ("Point", "hotkey:Ctrl+Alt+Shift+1"), ("Seg", "hotkey:Ctrl+Alt+Shift+2"),
    ("Line", "hotkey:Ctrl+Alt+Shift+3"), ("Ray", "hotkey:Ctrl+Alt+Shift+4"),
    ("Circ", "hotkey:Ctrl+Alt+Shift+5"), ("Angle", "hotkey:Ctrl+Alt+Shift+6"),
    ("Tri", "hotkey:Ctrl+Alt+Shift+7"), ("Meas", "hotkey:Ctrl+Alt+Shift+8"),
    ("Trig", "hotkey:Ctrl+Alt+Shift+9"), ("Name", "hotkey:Ctrl+Alt+Shift+0"),
    ("Label", "hotkey:Ctrl+Alt+Shift+B"), ("Apply", "hotkey:Ctrl+Alt+Shift+A"),
    ("←", "key:ArrowLeft"), ("→", "key:ArrowRight"), ("↑", "key:ArrowUp"),
    ("↓", "key:ArrowDown"),
]
XL_BOTTOM_EXTRA = [
    ("↵", "key:Enter"), ("⌫", "key:Backspace"), ("Esc", "key:Escape"),
]


def uid(name: str) -> str:
    return str(uuid.uuid5(NS, name))


def cmap(path: str) -> set[int]:
    """Return the Unicode code points a TrueType font can draw."""
    data = Path(path).read_bytes()
    table_count = int.from_bytes(data[4:6], "big")
    tables = {}
    for i in range(table_count):
        entry = 12 + i * 16
        tag = data[entry:entry + 4].decode("ascii")
        offset = int.from_bytes(data[entry + 8:entry + 12], "big")
        length = int.from_bytes(data[entry + 12:entry + 16], "big")
        tables[tag] = data[offset:offset + length]
    cmap_table = tables["cmap"]
    count = int.from_bytes(cmap_table[2:4], "big")
    chosen = None
    for i in range(count):
        record = 4 + i * 8
        platform = int.from_bytes(cmap_table[record:record + 2], "big")
        encoding = int.from_bytes(cmap_table[record + 2:record + 4], "big")
        offset = int.from_bytes(cmap_table[record + 4:record + 8], "big")
        if (platform, encoding) in ((3, 10), (0, 4), (3, 1), (0, 3)):
            chosen = offset
            if (platform, encoding) == (3, 10):
                break
    if chosen is None:
        raise ValueError(f"no Unicode cmap in {path}")
    sub = cmap_table[chosen:]
    fmt = int.from_bytes(sub[0:2], "big")
    points: set[int] = set()
    if fmt == 4:
        seg_count = int.from_bytes(sub[6:8], "big") // 2
        end_at = 14
        start_at = end_at + 2 + seg_count * 2
        delta_at = start_at + seg_count * 2
        range_at = delta_at + seg_count * 2
        for i in range(seg_count):
            end = int.from_bytes(sub[end_at + i * 2:end_at + i * 2 + 2], "big")
            start = int.from_bytes(sub[start_at + i * 2:start_at + i * 2 + 2], "big")
            delta = int.from_bytes(sub[delta_at + i * 2:delta_at + i * 2 + 2], "big")
            range_offset = int.from_bytes(sub[range_at + i * 2:range_at + i * 2 + 2], "big")
            if start == 0xFFFF:
                continue
            for code in range(start, end + 1):
                if range_offset == 0:
                    glyph = (code + delta) & 0xFFFF
                else:
                    glyph_at = range_at + i * 2 + range_offset + (code - start) * 2
                    glyph = int.from_bytes(sub[glyph_at:glyph_at + 2], "big")
                    if glyph:
                        glyph = (glyph + delta) & 0xFFFF
                if glyph:
                    points.add(code)
    elif fmt == 12:
        groups = int.from_bytes(sub[12:16], "big")
        for i in range(groups):
            group = 16 + i * 12
            start = int.from_bytes(sub[group:group + 4], "big")
            end = int.from_bytes(sub[group + 4:group + 8], "big")
            points.update(range(start, end + 1))
    else:
        raise ValueError(f"unsupported cmap format {fmt} in {path}")
    return points


def font_covers(label: str, points: set[int]) -> bool:
    return all(ch.isspace() or ord(ch) in points for ch in label)


def font_for(label: str, size: int, tab: bool = False) -> ImageFont.FreeTypeFont:
    global MATH_CMAP, UI_CMAP
    if MATH_CMAP is None:
        MATH_CMAP = cmap(FONT_MATH)
        UI_CMAP = cmap(FONT_UI)
    if not tab and font_covers(label, MATH_CMAP):
        return ImageFont.truetype(FONT_MATH, size)
    if font_covers(label, UI_CMAP):
        return ImageFont.truetype(FONT_UI, size)
    raise ValueError(f"no installed font can draw {label!r}")


def draw_icon(label: str, path: Path, tab: bool = False) -> None:
    img = Image.new("RGB", (ICON, ICON), "#0b140e" if not tab else "#12351f")
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((4, 4, ICON - 5, ICON - 5), 16, outline="#22c55e", width=3)
    size = 28 if tab else (52 if len(label) <= 2 else 32 if len(label) <= 4 else 24)
    face = font_for(label, size, tab=tab)
    bbox = draw.textbbox((0, 0), label, font=face)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((ICON - w) / 2 - bbox[0], (ICON - h) / 2 - bbox[1]), label, font=face, fill="#ecfdf3")
    img.save(path)


def hotkey_settings(spec: str) -> dict:
    parts = spec.split("+")
    key = parts[-1]
    mods = set(parts[:-1])
    option = "Alt" in mods
    ctrl = "Ctrl" in mods
    shift = "Shift" in mods
    cmd = "Meta" in mods
    mask = (1 if shift else 0) + (2 if ctrl else 0) + (4 if option else 0) + (8 if cmd else 0)
    code = VK[key if len(key) > 1 else key.upper()]
    press = {
        "KeyCmd": cmd, "KeyCtrl": ctrl, "KeyShift": shift, "KeyOption": option,
        "KeyModifiers": mask, "NativeCode": code, "QTKeyCode": code, "VKeyCode": code,
    }
    release = {
        "KeyCmd": False, "KeyCtrl": False, "KeyShift": False, "KeyOption": False,
        "KeyModifiers": 0, "NativeCode": -1, "QTKeyCode": 33554431, "VKeyCode": -1,
    }
    return {"Coalesce": True, "Hotkeys": [press, release]}


def action_for(label: str, spec: str, image: str, action_id: str) -> dict:
    kind, _, value = spec.partition(":")
    if kind == "text":
        uuid_ = "com.elgato.streamdeck.system.text"
        settings = {"pastedText": value, "isSendingEnter": False}
        name = "Text"
    elif kind == "hotkey":
        uuid_ = "com.elgato.streamdeck.system.hotkey"
        settings = hotkey_settings(value)
        name = "Hotkey"
    elif kind == "key":
        uuid_ = "com.elgato.streamdeck.system.hotkey"
        settings = hotkey_settings(value)
        name = "Hotkey"
    elif kind == "page":
        uuid_ = "com.elgato.streamdeck.page.goto"
        settings = {"PageIndex": int(value)}
        name = "Go to Page"
    else:
        raise ValueError(spec)
    return {
        "ActionID": action_id,
        "LinkedTitle": False,
        "Name": name,
        "Resources": None,
        "Settings": settings,
        "State": 0,
        "States": [{
            "Image": image,
            "Title": label,
            "FontFamily": "",
            "FontSize": 11,
            "FontStyle": "",
            "FontUnderline": False,
            "ShowTitle": False,
            "TitleAlignment": "bottom",
            "TitleColor": "#ffffff",
        }],
        "UUID": uuid_,
    }


def chunk(items, size):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def build_device(kind: str) -> Path:
    spec = DEVICES[kind]
    cols, rows = spec["cols"], spec["rows"]
    # Bottom row stays free for tab buttons, matching the on-screen keyboard tabs.
    # One extra key is kept for Next or Prev when a tab needs more than one page.
    slots = cols * (rows - 1)
    pages = []  # (page name, list of (label, spec, tab?))
    tab_page_index = {}

    pages.append(("Tabs", [(name, "tab:" + name, True) for name in TABS]))
    tools_page_index = None
    if kind == "15-key":
        tools_page_index = len(pages)
        for n, group in enumerate(TOOLS_15, 1):
            pages.append((f"Graph tools {n}", [(label, action, label in ("Next", "Prev")) for label, action in group]))
    for tab, keys in TABS.items():
        # First pass: see how many pages this tab needs if every page can hold `slots` keys
        tab_page_index[tab] = len(pages)
        if len(keys) <= slots:
            pages.append((tab, [(label, action, False) for label, action in keys]))
            continue
        # Multi-page tabs keep one slot for Next or Prev, and two slots on a middle page
        remaining = list(keys)
        groups = []
        while remaining:
            first = not groups
            # Guess whether this chunk is the last; if not, reserve a turn key
            guess = slots - (0 if first else 1) - 1
            if len(remaining) <= (slots if first else slots - 1):
                groups.append(remaining)
                remaining = []
            else:
                groups.append(remaining[:guess])
                remaining = remaining[guess:]
        for n, group in enumerate(groups, 1):
            title = f"{tab} {n}"
            page_keys = [(label, action, False) for label, action in group]
            if n > 1:
                page_keys.append(("Prev", "page:PREV", True))
            if n < len(groups):
                page_keys.append(("Next", "page:NEXT", True))
            pages.append((title, page_keys))

    # Fill tab jumps now that page numbers are known
    filled = []
    for name, keys in pages:
        row = []
        for label, action, is_tab in keys:
            if action.startswith("tab:"):
                target = tab_page_index[action.split(":", 1)[1]]
                row.append((label, f"page:{target}", True))
            elif action == "page:TOOLS":
                row.append((label, f"page:{tools_page_index}", True))
            elif action == "page:PREV":
                row.append((label, f"page:{len(filled) - 1}", True))
            elif action == "page:NEXT":
                row.append((label, f"page:{len(filled) + 1}", True))
            else:
                row.append((label, action, is_tab))
        filled.append((name, row))

    outer = uid(f"{kind}-outer")
    page_ids = [uid(f"{kind}-page-{i}-{name}") for i, (name, _) in enumerate(filled)]
    work = ROOT / f"_build-{kind}"
    if work.exists():
        for old in work.rglob("*"):
            if old.is_file():
                old.unlink()
    profile_dir = work / f"{outer}.sdProfile"
    (profile_dir / "Profiles").mkdir(parents=True, exist_ok=True)

    top = {
        "AppIdentifier": "*",
        "Device": {"Model": spec["model"], "UUID": ""},
        "Name": spec["name"],
        "Pages": {
            "Current": page_ids[0],
            "Default": page_ids[0],
            "Pages": page_ids,
        },
        "Version": "3.0",
    }
    (profile_dir / "manifest.json").write_text(json.dumps(top, indent=2), encoding="utf-8")

    tab_row = [(name, f"page:{tab_page_index[name]}", True) for name in TABS]
    for index, ((name, keys), page_id) in enumerate(zip(filled, page_ids)):
        folder = profile_dir / "Profiles" / page_id.upper()
        images = folder / "Images"
        images.mkdir(parents=True, exist_ok=True)
        actions = {}
        def put(col, row, label, action, is_tab):
            icon_name = f"{index}-{col}-{row}.png"
            draw_icon(label, images / icon_name, tab=is_tab)
            actions[f"{col},{row}"] = action_for(
                label, action, f"Images/{icon_name}", uid(f"{kind}-{page_id}-{col}-{row}")
            )

        if name == "Tabs":
            # Opening page: Graph and drawing keys sit above the math-keyboard tabs
            start = START_15 if kind == "15-key" else START_XL
            for i, (label, action) in enumerate(start):
                filled_action = f"page:{tools_page_index}" if action == "page:TOOLS" else action
                put(i % cols, i // cols, label, filled_action, action == "page:TOOLS")
            for col, (label, action, is_tab) in enumerate(keys):
                put(col, rows - 1, label, action, is_tab)
            if kind == "XL":
                for offset, (label, action) in enumerate(XL_BOTTOM_EXTRA):
                    put(len(TABS) + offset, rows - 1, label, action, False)
        elif name.startswith("Graph tools"):
            for i, (label, action, is_tab) in enumerate(keys):
                col, row = i % cols, i // cols
                if row >= rows - 1:
                    break
                put(col, row, label, action, is_tab)
            for col, (label, action, is_tab) in enumerate(tab_row):
                put(col, rows - 1, label, action, is_tab)
        else:
            nav = [item for item in keys if item[0] in ("Prev", "Next")]
            symbols = [item for item in keys if item[0] not in ("Prev", "Next")]
            content = symbols + nav
            for i, (label, action, is_tab) in enumerate(content):
                col, row = i % cols, i // cols
                if row >= rows - 1:
                    break
                put(col, row, label, action, is_tab)
            for col, (label, action, is_tab) in enumerate(tab_row):
                put(col, rows - 1, label, action, is_tab)
        manifest = {
            "Controllers": [{"Actions": actions, "Type": "Keypad"}],
            "Icon": "",
            "Name": name,
        }
        (folder / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    out = ROOT / f"No-Lead-Required-{kind}.streamDeckProfile"
    if out.exists():
        out.unlink()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file in profile_dir.rglob("*"):
            if file.is_file():
                zf.write(file, file.relative_to(work).as_posix())
    for old in work.rglob("*"):
        if old.is_file():
            old.unlink()
    for old in sorted(work.rglob("*"), reverse=True):
        if old.is_dir():
            old.rmdir()
    work.rmdir()
    return out


def main() -> None:
    built = [build_device(kind) for kind in DEVICES]
    for path in built:
        print(path.name, path.stat().st_size)


if __name__ == "__main__":
    main()
