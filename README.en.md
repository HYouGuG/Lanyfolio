# Lanyfolio

English · [简体中文](README.md) · [Interactive tour](https://hyougug.github.io/Lanyfolio/en.html)

**Local bookmark manager for Windows x64 · v0.1.2 · GPL-3.0-only**

Bring bookmarks from Chrome, Edge and Firefox into one library. File them by topic, put everyday links in quick groups and choose a browser profile when you open a page. Your folders and Windows `.url` shortcuts remain usable outside the app.

[Download Windows x64](https://github.com/HYouGuG/Lanyfolio/releases/latest) · [Chrome Web Store](https://chromewebstore.google.com/detail/khjbkmaijhdlgjnofhbblefoalambfdi?hl=en) · [User guide](docs/guide.en.txt) · [Release notes](docs/changes.en.txt) · [Privacy](PRIVACY.en.md) · [Issues](https://github.com/HYouGuG/Lanyfolio/issues)

[![Lanyfolio v0.1.2 in Compact view with example folders and bookmarks](docs/preview/en-day.jpg)](https://hyougug.github.io/Lanyfolio/en.html)

*The screenshots show the v0.1.2 interface with sample bookmarks, icons and profiles.*

## First steps

1. Download the file ending in `Windows-x64.zip`, extract the whole archive and run `览页.exe`. You need Microsoft Edge WebView2. Select a dedicated local folder. Back up an existing library first.
2. Choose a language on the welcome screen or under **Settings → Language**. The initial choice follows your Windows display language. Your titles, folders and notes stay in their original language.
3. Paste a link with **Ctrl + V** or import HTML from your browser in Settings. Drag bookmarks onto folders or select several to tag them together.
4. Right-click a bookmark to add it to a quick group. Edit the group to switch between lists and tiles.

## A tour of the features

### One library for every browser

Export bookmarks as HTML from each browser. Import the files one at a time in Settings. Lanyfolio keeps your folder structure and skips duplicates and invalid addresses.

Already have a folder of Windows .url shortcuts? Back it up, then select it as your library. To take your links to another browser, export HTML at any time.

### Find the five links that still need a home

Select Design to see its whole tree. Choose This level to see only the five links you haven’t filed under Inspiration, Fonts or Illustration. Unfiled does the same at the library root.

Drag a folder by the dots to reorder it. Its color stays with it. Drop it onto another folder and check the paths and bookmark count before confirming a move on disk.

![The Design folder includes 114 bookmarks. Just five sit directly inside it.](docs/preview/en-folder.jpg)

### Group a project without moving its files

Drag from the space between cards to select a batch. Hold Ctrl or Shift to add more. Apply a tag like Spring refresh to fonts, a palette and a reference article across folders.

Batch mode lets you select across pages, move items, add them to a quick group or send them to Trash. Drag one bookmark straight onto a folder to move it.

### A few words are enough

Press Ctrl + K or Ctrl + F and combine words from a title, domain, tag, folder or note. Select a folder first to narrow the search. Sort by domain, title, visits, last visit or date added.

Duplicate URLs brings together copies with different titles. Compare folders before deleting. Restore a bookmark from Trash to bring its group entries back too.

### One link, more than one account

Click a bookmark to open it in the default browser. Hover to choose another. Numbered badges distinguish profiles of the same browser. Hover over a badge to read its name.

Put your most used profiles first in Settings. The order also applies to the context menu and the drop targets above Quick groups. Press F5 to detect newly installed browsers.

### Save a page while you’re reading it

Enable integration in Settings → Browser integration → Manage. Install [Save to Lanyfolio for Chrome](https://chromewebstore.google.com/detail/khjbkmaijhdlgjnofhbblefoalambfdi?hl=en). For Edge, load the bundled extension folder in Developer mode while the store listing is pending. Use only one copy per profile.

Click the extension or press Alt + Shift + L. Check the title and URL, then choose a folder, add tags and confirm in Lanyfolio. You can also open quick group links in the current profile, even with the desktop window closed.

![Save to Lanyfolio showing a tile group and a list](docs/preview/en-popup.jpg)

![Send a page to Lanyfolio, then choose a folder, tags and a note.](docs/preview/en-extension.jpg)

### Keep a single bookmark in several projects

File a style guide once and put it in both Daily tools and Spring refresh. Editing it updates both entries. Removing a group leaves the original shortcut alone.

Drag group headers between columns. Mix lists with small, medium, wide and large tiles. Leave gaps in the six-column grid. Drop a tile on a browser badge to open it in that profile.

![Lists and tiles share the same underlying bookmarks.](docs/preview/en-group.jpg)

### Read the notes or scan the icons

Use cards for notes, Compact to scan more links and List to compare paths and dates. Hide URLs with the eye button and keep searching for domains. Domain highlighting has its own switch.

Resize the sidebar, switch themes and change languages without renaming your bookmarks. Export display settings as JSON to bring these preferences to another computer.

### Keep the folder and everything in it

No account required. Double-click a .url in File Explorer to open it. Switch libraries in Settings to keep work and personal collections separate.

For a full backup, exit Lanyfolio and copy the entire library, including the hidden .leafmark folder. It holds tags, notes, groups, history, icons and trash. HTML exports leave out some of this data.

## Integration and data

The store extension needs desktop v0.1.1 or later. Use v0.1.2 on both sides for language switching. Stores review updates separately. To load the bundled extension, enable Developer mode in Chrome or Edge and choose **Load unpacked** for the `extension` folder beside the app. Enable integration again after moving the program.

Integration registers a local helper and the `lanyfolio://` protocol for your Windows account. The extension requests only `activeTab` and `nativeMessaging`. Each connected profile can see the same quick groups. Data is stored locally in plain text. Creating a bookmark or refreshing icons can contact the relevant websites. See the [privacy policy](PRIVACY.en.md).

## Build from source

Use Windows x64, stable Rust, MSVC C++ Build Tools, Windows SDK, WebView2, PowerShell 7 and Node.js 22 or later. No npm installation is needed.

~~~powershell
cargo test --release --locked
node --test tests/browser.test.cjs
.\package.ps1
~~~

The Windows package is written to `dist/`. Use `-Offline` with cached dependencies. Use `-OutputDirectory` for an isolated test build. The desktop UI in `ui/` and offline help are compiled into the Rust executable. The Manifest V3 source is in `extension/`. The store packaging script removes the development key.

Released under [GPL-3.0-only](LICENSE). Third-party notices ship in `THIRD_PARTY.txt`.
