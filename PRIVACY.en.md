# Lanyfolio and Save to Lanyfolio privacy policy

English · [简体中文](PRIVACY.md)

This policy covers the Windows app and the Chrome and Microsoft Edge extension maintained by [HYouGuG](https://github.com/HYouGuG). Policy date December 27, 2026.

## When you use the extension

- Opening the popup with the toolbar button or shortcut uses `activeTab` to display the current page title and URL. On restricted pages, you can paste a URL. The extension does not read your full browsing history, page body, passwords or cookies.
- When you ask to save, `nativeMessaging` sends the title and URL to Lanyfolio on the same computer. If the connection fails, you can choose to use a `lanyfolio://` link. Links, launch arguments and URL parameters may contain sensitive information. Check them before sending. A bookmark is written only after you confirm in the desktop app.
- When you open or refresh the popup, the local helper returns quick group names, page titles and URLs, positions, tile sizes, theme, language and some cached icons. The extension has no persistent site access and does not sync browser bookmarks in the background.
- Clicking a group link visits the website in the current browser profile. Every connected profile under the same Windows account can see the current library’s quick groups. Enable the extension only in profiles where you want that access.

## Storage and network access

The extension creates no remote account and keeps no separate persistent bookmark database. The desktop app saves shortcuts and folders in a local directory you select. The hidden `.leafmark` directory holds the index, tags, notes, visit records, groups, icon cache and trash. Preferences are in `%LOCALAPPDATA%\Lanyfolio` or the portable `profile` folder. Data is stored in plain text. Check access to shared computers, sync folders, exports and backups.

Creating a web bookmark, refreshing icons or opting into automatic icon retrieval while browsing can contact the relevant site and icon resources it specifies. Sites may receive normal connection information such as your IP address. Requests do not include the full original bookmark path, private notes or browser login credentials. Automatic retrieval while browsing is off by default. Turning it off still allows retrieval on creation and manual refresh.

Lanyfolio does not upload your bookmarks or browsing activity to a developer server, use advertising or analytics trackers, sell user data or use it for ads, credit decisions or unrelated purposes. Sites you visit and sync services you choose have their own policies.

## Retention and removal

Bookmarks stay on your computer until you delete them. Removing a quick group entry leaves the bookmark intact. Deleted bookmarks can be permanently removed from Trash. To remove all local data, disable integration in Settings, remove the extension from each profile and exit the app. Review your libraries, hidden data directories, preferences and backups before deleting anything you no longer need. Uninstalling the extension alone leaves your bookmarks in place.

## Contact and updates

Updates will be posted here. Contact the maintainer via [GitHub Issues](https://github.com/HYouGuG/Lanyfolio/issues). Reports are public. Omit real bookmarks, sensitive URLs, personal files and private screenshots.
