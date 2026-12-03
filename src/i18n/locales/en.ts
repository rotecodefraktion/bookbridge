/**
 * English strings. This is the reference locale: every other locale must
 * define exactly the same keys (enforced by the `Translations` type) and the
 * same `{placeholders}` (enforced by `i18n.test.ts`).
 *
 * Keys are grouped by the place where they are shown. Placeholders use the
 * `{name}` syntax and are filled in by `t(key, { name: value })`.
 */
export const en = {
  // Commands and ribbon
  'command.sync': 'Sync with BookStack',
  'command.pull': 'Pull from BookStack',
  'command.pullBook': 'Pull book...',
  'command.push': 'Push to BookStack',
  'command.pushBook': 'Push book...',
  'command.syncBook': 'Sync book...',
  'ribbon.sync': 'BookBridge sync',
  'bookPicker.noDescription': 'No description',

  // Shared buttons
  'common.apply': 'Apply',
  'common.cancel': 'Cancel',
  'common.skip': 'Skip',

  // Status bar
  'status.ready': 'Ready',
  'status.syncing': 'Syncing...',
  'status.pulling': 'Pulling...',
  'status.pushing': 'Pushing...',
  'status.syncingBook': 'Syncing {book}...',
  'status.pullingBook': 'Pulling {book}...',
  'status.pushingBook': 'Pushing {book}...',
  'status.loadingMapping': 'Loading mapping...',
  'status.loadingRemote': 'Loading remote state...',
  'status.scanningLocal': 'Scanning local files...',
  'status.syncingCounts': 'Syncing: {pull} pull, {push} push, {newLocal} new local...',
  'status.awaitingDelete': 'Awaiting delete confirmation...',
  'status.loadingBooks': 'Loading books...',
  'status.loadingBookContents': 'Loading book contents...',
  'status.pullingPage': 'Pulling {current}/{total}: {name}',
  'status.generatingIndex': 'Generating index files...',
  'status.injectingNavigation': 'Injecting navigation...',
  'status.fetchingBooks': 'Fetching BookStack books...',
  'status.pushingPage': 'Pushing {current}/{total}: {name}',
  'status.relinking': 'Updating links between new pages...',

  // Sync summary (joined with ", ")
  'summary.pulled': '{count} pulled',
  'summary.pushed': '{count} pushed',
  'summary.skipped': '{count} skipped',
  'summary.conflicts': '{count} conflicts',
  'summary.errors': '{count} errors',
  'summary.noChanges': 'No changes',

  // Notices (shown with a "BookBridge: " prefix)
  'notice.configureConnection': 'Please configure the connection in the settings',
  'notice.connectionCancelledHttp': 'Connection cancelled — use HTTPS for secure connections',
  'notice.syncInProgress': 'Sync already in progress',
  'notice.authFailed': 'Authentication failed. Check your API token in the settings.',
  'notice.syncFailed': 'Sync failed — {message}',
  'notice.enterUrl': 'Please enter a BookStack URL',
  'notice.httpInsecure': 'Warning — using HTTP is insecure. HTTPS is recommended.',
  'notice.urlMustBeHttps': 'The URL must start with https://',
  'notice.enterToken': 'Please enter the API token ID and secret',
  'notice.connectionSuccess': 'Connection successful!',
  'notice.connectionFailed': 'Connection failed — {message}',
  'notice.configureFirst': 'Configure the connection first',
  'notice.booksLoaded': 'Loaded {count} books',
  'notice.booksLoadFailed': 'Failed to load books — {message}',
  'notice.noBooksToPull': 'No books to pull',
  'notice.pullComplete': 'Pull complete — {summary}',
  'notice.noLocalChanges': 'No local changes to push',
  'notice.pushCancelled': 'Push cancelled',
  'notice.pushComplete': 'Push complete — {summary}',
  'notice.syncComplete': 'Sync complete — {summary}',

  // Settings tab
  'settings.title': 'BookBridge settings',
  'settings.language.name': 'Language',
  'settings.language.desc':
    'Language of the plugin interface. "Automatic" follows the Obsidian language and falls back to the system language. Command names change after Obsidian is restarted.',
  'settings.language.auto': 'Automatic ({language})',
  'settings.connection.heading': 'Connection',
  'settings.url.name': 'BookStack URL',
  'settings.url.desc': 'Base URL of your BookStack instance (e.g. https://books.example.com)',
  'settings.warnHttp.name': 'Warn about insecure HTTP',
  'settings.warnHttp.desc':
    'Ask for confirmation before connecting to a BookStack URL that uses HTTP instead of HTTPS (local addresses such as localhost are never asked about). Turn this off only on a network you trust.',
  'settings.tokenId.name': 'API token ID',
  'settings.tokenId.desc': 'Your BookStack API token ID',
  'settings.tokenId.placeholder': 'Token ID',
  'settings.tokenSecret.name': 'API token secret',
  'settings.tokenSecret.desc': 'Your BookStack API token secret',
  'settings.tokenSecret.placeholder': 'Token secret',
  'settings.testConnection.name': 'Test connection',
  'settings.testConnection.desc': 'Verify your BookStack connection',
  'settings.testConnection.button': 'Test',
  'settings.sync.heading': 'Sync',
  'settings.syncFolder.name': 'Sync folder',
  'settings.syncFolder.desc': 'Vault folder for synced BookStack content',
  'settings.syncMode.name': 'Sync mode',
  'settings.syncMode.desc': 'Direction of synchronization',
  'settings.syncMode.bidirectional': 'Bidirectional',
  'settings.syncMode.pull': 'Pull only (BookStack → Obsidian)',
  'settings.syncMode.push': 'Push only (Obsidian → BookStack)',
  'settings.conflict.name': 'Conflict strategy',
  'settings.conflict.desc': 'How to handle conflicts when both sides changed',
  'settings.conflict.ask': 'Ask me (show diff)',
  'settings.conflict.local': 'Local wins (Obsidian)',
  'settings.conflict.remote': 'Remote wins (BookStack)',
  'settings.assets.heading': 'Assets',
  'settings.downloadAssets.name': 'Download assets',
  'settings.downloadAssets.desc': 'Download images and attachments locally',
  'settings.assetFolder.name': 'Asset folder',
  'settings.assetFolder.desc': 'Subfolder name for downloaded assets',
  'settings.autoSync.heading': 'Auto sync',
  'settings.autoSync.name': 'Enable auto sync',
  'settings.autoSync.desc': 'Automatically sync at a regular interval',
  'settings.autoSyncInterval.name': 'Auto sync interval',
  'settings.autoSyncInterval.desc': 'Interval in minutes between automatic syncs',
  'settings.developer.heading': 'Developer',
  'settings.debug.name': 'Debug logging',
  'settings.debug.desc': 'Enable verbose debug logging to the developer console',
  'settings.books.heading': 'Book selection',
  'settings.books.name': 'Select books to sync',
  'settings.books.desc':
    'Choose which books to sync. Leave empty to sync all books. Click "Load books" after testing the connection.',
  'settings.books.load': 'Load books',
  'settings.books.empty': 'No books loaded. Click "Load books" to fetch the list.',
  'settings.books.selectAll': 'Select all',
  'settings.books.deselectAll': 'Deselect all',
  'settings.books.allInfo': 'All books will be synced (none specifically selected).',

  // Conflict dialogs
  'conflict.title': 'Sync conflict',
  'conflict.changedBoth': '"{name}" was changed both locally and in BookStack.',
  'conflict.local': 'Local (Obsidian)',
  'conflict.remote': 'Remote (BookStack)',
  'conflict.keepLocal': 'Keep local',
  'conflict.keepRemote': 'Keep remote',
  'conflict.batchTitle': '{count} sync conflicts',
  'conflict.keepAllLocal': 'Keep all local',
  'conflict.keepAllRemote': 'Keep all remote',
  'conflict.moreLines': '... ({count} more lines)',

  // Delete dialog
  'delete.title': 'Delete synchronization',
  'delete.localHeading': 'Deleted locally',
  'delete.localDesc': 'These files were deleted from Obsidian. Delete them from BookStack too?',
  'delete.remoteHeading': 'Deleted remotely',
  'delete.remoteDesc': 'These pages were deleted from BookStack. Remove the local files?',
  'delete.warning': '⚠ This action cannot be undone.',
  'delete.delete': 'Delete',
  'delete.unlink': 'Keep (unlink)',

  // Insecure connection dialog
  'http.title': '⚠️ Insecure connection',
  'http.body':
    'The BookStack URL uses HTTP instead of HTTPS. Your API token is sent unencrypted and can be read by third parties.',
  'http.hint':
    'This is acceptable for local development (localhost). Servers on the internet should use HTTPS.',
  'http.connectAnyway': 'Connect anyway',

  // Push confirmation dialog
  'push.title': 'Push to BookStack',
  'push.willUpdate': '{count} page(s) will be updated.',
  'push.willCreate': '{count} new page(s) will be created.',
  'push.badgeNew': '[NEW]',
  'push.badgeUpdate': '[UPDATE]',
  'push.button': 'Push',
};

export type TranslationKey = keyof typeof en;
export type Translations = Record<TranslationKey, string>;
