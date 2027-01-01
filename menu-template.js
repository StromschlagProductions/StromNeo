'use strict';

// The same menu is used by Electron and the installed web app. Only the
// host provides native actions, accelerator handling and file operations.
// Remove unavailable commands and any separators they would leave behind.
function featureTemplate(items, features, web) {
  const kept = items.filter((it) => !(web && it.desktopOnly) && (!it.feature || !!features[it.feature])).map((it) => {
    const { feature: _, desktopOnly: _desktop, ...item } = it;
    return Array.isArray(item.submenu) ? { ...item, submenu: featureTemplate(item.submenu, features, web) } : item;
  });
  const shown = (it) => it.visible !== false;
  return kept.filter((it, i) => {
    if (it.type !== 'separator' || !shown(it)) return true;
    const before = kept.slice(0, i).filter(shown).pop();
    const after = kept.slice(i + 1).find(shown);
    return !!before && !!after && before.type !== 'separator';
  });
}

function stromNeoMenuTemplate({
  t, isMac, isWin, sendToWindow, pageKey, toggleFullscreen, chooseFolder, pocketInfo,
  scriptState, bookOpenState, viewState, pagesState, pageWidthState, typewriterState,
  flushState, poetryState, featuresState, web = false, fileExtras = []
}) {
  // macOS and Windows name faces that ship with the OS. Linux has none of
  // them, so the menu names the faces bundled in fonts/ (see styles.css).
  // The Windows list stays the one the renderer already understands.
  const bodyFonts = isMac
    ? ['Charter ITC Std', 'Georgia', 'Palatino', 'Baskerville', 'Hoefler Text', 'Iowan Old Style', 'Jost', 'iA Writer Quattro']
    : isWin
      ? ['Charter ITC Std', 'Georgia', 'Palatino', 'Baskerville', 'Cambria', 'Constantia', 'Jost', 'iA Writer Quattro']
      : ['Charter ITC Std', 'Gelasio', 'TeX Gyre Pagella', 'Libre Baskerville', 'Alegreya', 'Source Serif Pro', 'Jost', 'iA Writer Quattro'];
  const template = [
    // appMenu exists only on macOS — including it on Windows throws,
    // which is exactly what kept NEO from ever opening a window there
    ...(isMac ? [{
      role: 'appMenu',
      submenu: [
        { role: 'about', label: t('About NEO').replace('NEO', 'StromNeo') },
        { type: 'separator' },
        { label: t('Options…'), click: () => sendToWindow({ type: 'options' }) },
        { type: 'separator' },
        { role: 'services', label: t('Services') },
        { type: 'separator' },
        { role: 'hide', label: t('Hide NEO').replace('NEO', 'StromNeo') },
        { role: 'hideOthers', label: t('Hide Others') },
        { role: 'unhide', label: t('Show All') },
        { type: 'separator' },
        { role: 'quit', label: t('Quit NEO').replace('NEO', 'StromNeo') }
      ]
    }] : []),
    {
      label: t('File'),
      submenu: [
        ...fileExtras,
        {
          label: t('Export'),
          ...(web ? { enabled: bookOpenState } : {}),
          submenu: scriptState.on ? [
            { label: 'PDF (.pdf)', click: () => sendToWindow({ type: 'export', format: 'pdf' }) },
            { label: 'Fountain (.fountain)', click: () => sendToWindow({ type: 'export', format: 'fountain' }) },
            { label: 'Final Draft (.fdx)', click: () => sendToWindow({ type: 'export', format: 'fdx' }) }
          ] : [
            { feature: 'exports', label: t('Plain Text (.txt)'), click: () => sendToWindow({ type: 'export', format: 'txt' }) },
            { feature: 'exports', label: 'Markdown (.md)', click: () => sendToWindow({ type: 'export', format: 'md' }) },
            { feature: 'exports', label: t('Web Page (.html)'), click: () => sendToWindow({ type: 'export', format: 'html' }) },
            { label: 'PDF (.pdf)', click: () => sendToWindow({ type: 'export', format: 'pdf' }) },
            { label: 'Word (.docx)', click: () => sendToWindow({ type: 'export', format: 'docx' }) },
            { label: 'EPUB (.epub)', click: () => sendToWindow({ type: 'export', format: 'epub' }) },
            { type: 'separator' },
            { desktopOnly: true, label: t('Paperback for KDP…'), click: () => sendToWindow({ type: 'export', format: 'paperback' }) },
            { feature: 'exports', label: t('Manuscript Format…'), click: () => sendToWindow({ type: 'export', format: 'manuscript' }) }
          ]
        },
        { type: 'separator' },
        {
          desktopOnly: true, label: t('Email Draft to Myself'),
          accelerator: 'CmdOrCtrl+E',
          click: () => sendToWindow({ type: 'emailDraft' })
        },
        { desktopOnly: true, label: t('Email Settings…'), click: () => sendToWindow({ type: 'emailSettings' }) },
        { type: 'separator' },
        // shown, not registered: the window answers ⌘S itself, so it works the
        // same in Pocket with a keyboard and never fires twice
        { label: t('Take Snapshot'), accelerator: 'CmdOrCtrl+S', registerAccelerator: false, click: () => sendToWindow({ type: 'snapshot' }) },
        { type: 'separator' },
        { feature: 'covers', desktopOnly: true, label: t('Cover Art…'), click: () => sendToWindow({ type: 'coverArt' }) },
        {
          label: t('Goals…'),
          accelerator: 'CmdOrCtrl+,',
          click: () => sendToWindow({ type: 'stats' })
        },
        { type: 'separator' },
        {
          label: t('Import Manuscripts…'),
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => sendToWindow({ type: 'import' })
        },
        {
          feature: 'exports',
          label: t('Import Chapters…'),
          enabled: bookOpenState && !scriptState.on,
          click: () => sendToWindow({ type: 'importChapters' })
        },
        { feature: 'penNames', label: t('Reshelve a Book…'), click: () => sendToWindow({ type: 'reshelve' }) },
        { desktopOnly: true, label: t('Library Folder…'), click: chooseFolder },
        { type: 'separator' },
        ...(isMac ? [] : [{ label: t('Options…'), click: () => sendToWindow({ type: 'options' }) }, { type: 'separator' }]),
        ...(isMac ? [{ role: 'close', label: t('Close Window') }] : [{ desktopOnly: true, role: 'quit', label: t('Quit') }])
      ]
    },
    {
      // macOS slips Writing Tools and AutoFill into this menu on its own;
      // hideSystemEditItems() hides them again (see below)
      label: t('Edit'),
      submenu: [
        // standard items carry their own labels, so they follow NEO's language
        { role: 'undo', label: t('Undo') }, { role: 'redo', label: t('Redo') },
        { type: 'separator' },
        { role: 'cut', label: t('Cut') }, { role: 'copy', label: t('Copy') }, { role: 'paste', label: t('Paste') },
        { role: 'pasteAndMatchStyle', label: t('Paste and Match Style') }, { role: 'selectAll', label: t('Select All') },
        { type: 'separator' },
        {
          label: isMac || web ? t('Find & Replace') : t('Find & Replace').replace(/&/g, '&&'),
          accelerator: 'CmdOrCtrl+F',
          click: () => sendToWindow({ type: 'find' })
        },
        {
          label: t('Spellcheck Pass'),
          accelerator: 'CmdOrCtrl+;',
          // shown, not registered: the window answers the ; character itself
          // (isSpellcheckShortcut). Windows matches an accelerator by key
          // position, so on some layouts this one and ⌘/ landed on the same
          // key and one press did both (#282).
          registerAccelerator: false,
          click: () => sendToWindow({ type: 'spellcheck' })
        }
      ]
    },
    {
      label: t('Format'),
      submenu: [
        {
          visible: !scriptState.on, // a script is set in Courier Prime
          label: t('Body Font'),
          submenu: [
            // A font the writer picked from their own computer is not in the list, and a radio
            // group with nothing checked shows the first built-in as chosen. Show the font in use
            // (#295).
            ...(viewState.bodyFont && !bodyFonts.includes(viewState.bodyFont)
              ? [{
                  label: viewState.bodyFont,
                  type: 'radio',
                  checked: true,
                  click: () => sendToWindow({ type: 'bodyFont', value: viewState.bodyFont })
                }]
              : []),
            ...bodyFonts.map((f) => ({
              label: f,
              type: 'radio',
              checked: viewState.bodyFont === f,
              click: () => sendToWindow({ type: 'bodyFont', value: f })
            })),
            { type: 'separator' },
            { feature: 'formatting', label: t('Other Font…'), click: () => sendToWindow({ type: 'bodyFontPick' }) }
          ]
        },
        {
          visible: !scriptState.on,
          label: t('Drop Cap Style'),
          // one radio group, so no separator before Off: Electron starts a new group at a
          // separator and ticks the first item of a group with nothing checked, so Off on its
          // own was ticked beside the style in use (#422)
          submenu: [
            { label: t('Literary'), type: 'radio', checked: viewState.dropCap === 'literary', click: () => sendToWindow({ type: 'dropCap', value: 'literary' }) },
            { label: t('Fantasy'), type: 'radio', checked: viewState.dropCap === 'fantasy', click: () => sendToWindow({ type: 'dropCap', value: 'fantasy' }) },
            { label: t('Sci-Fi'), type: 'radio', checked: viewState.dropCap === 'scifi', click: () => sendToWindow({ type: 'dropCap', value: 'scifi' }) },
            { label: t('Off'), type: 'radio', checked: viewState.dropCap === 'none', click: () => sendToWindow({ type: 'dropCap', value: 'none' }) }
          ]
        },
        {
          feature: 'formatting',
          visible: !scriptState.on, // a script's elements are placed where they print
          label: t('Align Paragraph'),
          submenu: [
            { label: t('Left'), accelerator: 'CmdOrCtrl+Shift+L', type: 'radio', checked: viewState.align === 'left', click: () => sendToWindow({ type: 'align', value: 'left' }) },
            { label: t('Center'), accelerator: 'CmdOrCtrl+Shift+C', type: 'radio', checked: viewState.align === 'center', click: () => sendToWindow({ type: 'align', value: 'center' }) },
            { label: t('Right'), accelerator: 'CmdOrCtrl+Shift+R', type: 'radio', checked: viewState.align === 'right', click: () => sendToWindow({ type: 'align', value: 'right' }) },
            { label: t('Justify'), accelerator: 'CmdOrCtrl+Shift+J', type: 'radio', checked: viewState.align === 'justify', click: () => sendToWindow({ type: 'align', value: 'justify' }) }
          ]
        },
        {
          feature: 'formatting',
          visible: !scriptState.on,
          enabled: bookOpenState,
          label: t('Align Book Prose'),
          submenu: [['Left', 'left'], ['Center', 'center'], ['Right', 'right'], ['Justify', 'justify']].map(([label, value]) => ({
            label: t(label), click: () => sendToWindow({ type: 'alignBook', value })
          }))
        },
        { type: 'separator' },
        { label: t('Larger Text'), accelerator: 'CmdOrCtrl-Plus', click: () => sendToWindow({ type: 'fontSize', value: 1 }) },
        { label: t('Smaller Text'), accelerator: 'CmdOrCtrl-Minus', click: () => sendToWindow({ type: 'fontSize', value: -1 }) },
        { label: t('Reset Text Size'), accelerator: 'CmdOrCtrl+0', click: () => sendToWindow({ type: 'fontSize', value: 0 }) },
        { type: 'separator', visible: !scriptState.on },
        {
          feature: 'pages',
          visible: !scriptState.on, // a script has its own pages
          label: t('Show Pages'),
          type: 'checkbox',
          checked: pagesState.paged,
          click: () => sendToWindow({ type: 'pagedView' })
        },
        {
          feature: 'pages',
          visible: !scriptState.on,
          label: t('Two Pages Side by Side'),
          type: 'checkbox',
          checked: pagesState.twoUp,
          enabled: pagesState.paged, // greyed out until the pages are shown
          click: () => sendToWindow({ type: 'twoPageView' })
        },
        {
          feature: 'pages',
          visible: !scriptState.on, // a script is set to its own page
          label: t('Page Width'),
          submenu: [['regular', t('Regular')], ['wide', t('Wide')], ['wider', t('Wider')]].map(([value, label]) => ({
            label,
            type: 'radio',
            checked: pageWidthState === value,
            click: () => sendToWindow({ type: 'pageWidth', value })
          }))
        },
        { type: 'separator' },
        {
          label: t('Typewriter Scrolling'),
          accelerator: 'CmdOrCtrl+Shift+T',
          type: 'checkbox',
          checked: typewriterState,
          click: () => sendToWindow({ type: 'typewriter' })
        },
        { type: 'separator' },
        // tick when the caret sits in one; the keys are the editor's own
        // (they split or continue a paragraph, which a menu item can't), so
        // they're shown, not registered (pageKey)
        // a script's elements stand where a book's paragraph kinds do
        ...(scriptState.on ? [
          [t('Scene Heading'), 'heading'], [t('Action'), 'action'], [t('Character'), 'character'], [t('Parenthetical'), 'paren'],
          [t('Dialogue'), 'dialogue'], [t('Transition'), 'transition'], [t('Shot'), 'shot']
        ].map(([label, value], i) => ({
          label,
          ...pageKey('CmdOrCtrl+' + (i + 1), () => sendToWindow({ type: 'scriptElement', value })),
          type: 'radio',
          checked: scriptState.element === value
        })) : []),
        // the script's own style, kept with that script
        ...(scriptState.on ? [
          { type: 'separator' },
          { label: t('Underline Scene Headings'), type: 'checkbox', checked: scriptState.underline, click: () => sendToWindow({ type: 'scriptStyle', value: 'underline' }) },
          { label: t('(CONT\'D) for a Returning Speaker'), type: 'checkbox', checked: scriptState.contd, click: () => sendToWindow({ type: 'scriptStyle', value: 'contd' }) }
        ] : []),
        {
          visible: !scriptState.on,
          label: t('Flush Paragraph'),
          ...pageKey('Shift+Enter', () => sendToWindow({ type: 'flush' })),
          type: 'checkbox',
          checked: flushState
        },
        {
          feature: 'poetry',
          visible: !scriptState.on,
          label: t('Poetry Paragraph'),
          ...pageKey('CmdOrCtrl+Shift+Enter', () => sendToWindow({ type: 'poetry' })),
          type: 'checkbox',
          checked: poetryState
        }
      ]
    },
    {
      label: t('View'),
      submenu: [
        {
          label: t('Keyboard Shortcuts…'),
          accelerator: 'CmdOrCtrl+/',
          registerAccelerator: false, // the window answers / and ? itself (isHelpShortcut)
          click: () => sendToWindow({ type: 'help' })
        },
        { type: 'separator' },
        {
          label: t('Full Screen'),
          accelerator: 'CmdOrCtrl+Shift+F',
          click: toggleFullscreen
        },
        {
          feature: 'focus',
          label: t('Focus Mode'),
          submenu: [
            { label: t('Cycle'), accelerator: 'CmdOrCtrl+Shift+O', click: () => sendToWindow({ type: 'focusCycle' }) },
            { type: 'separator' },
            { label: t('Sentence'), type: 'radio', checked: viewState.focus === 'sentence', click: () => sendToWindow({ type: 'focus', value: 'sentence' }) },
            { label: t('Paragraph'), type: 'radio', checked: viewState.focus === 'paragraph', click: () => sendToWindow({ type: 'focus', value: 'paragraph' }) },
            { label: t('Off'), type: 'radio', checked: viewState.focus === 'off', click: () => sendToWindow({ type: 'focus', value: 'off' }) }
          ]
        },
        { type: 'separator' },
        {
          label: t('Page'),
          submenu: [
            { label: t('Night'), type: 'radio', checked: !['paper', 'light', 'warm-gray', 'stromscript', 'stromscript-dark'].includes(viewState.pageTheme), click: () => sendToWindow({ type: 'pageTheme', value: 'night' }) },
            { label: t('Paper'), type: 'radio', checked: viewState.pageTheme === 'paper', click: () => sendToWindow({ type: 'pageTheme', value: 'paper' }) },
            // white paper in a light room: the whole app, shelf included
            { label: t('Light'), type: 'radio', checked: viewState.pageTheme === 'light', click: () => sendToWindow({ type: 'pageTheme', value: 'light' }) },
            { label: t('Warm Gray'), type: 'radio', checked: viewState.pageTheme === 'warm-gray', click: () => sendToWindow({ type: 'pageTheme', value: 'warm-gray' }) },
            { label: t('StromSkript'), type: 'radio', checked: viewState.pageTheme === 'stromscript', click: () => sendToWindow({ type: 'pageTheme', value: 'stromscript' }) },
            { label: t('StromSkript Dark'), type: 'radio', checked: viewState.pageTheme === 'stromscript-dark', click: () => sendToWindow({ type: 'pageTheme', value: 'stromscript-dark' }) }
          ]
        },
        {
          label: t('Brighter Interface'),
          type: 'checkbox',
          checked: viewState.uiBright,
          click: () => sendToWindow({ type: 'uiBright' })
        }
      ]
    },
    {
      desktopOnly: true, role: 'windowMenu',
      label: t('Window'),
      submenu: [
        { role: 'minimize', label: t('Minimize') },
        { role: 'zoom', label: t('Zoom') },
        ...(isMac
          ? [{ type: 'separator' }, { role: 'front', label: t('Bring All to Front') }]
          : [{ role: 'close', label: t('Close') }])
      ]
    },
    {
      label: t('Help'),
      submenu: [
        {
          label: t('NEO Shortcuts').replace('NEO', 'StromNeo'),
          click: () => sendToWindow({ type: 'help' })
        },
        {
          label: t('What’s New in NEO…').replace('NEO', 'StromNeo'),
          click: () => sendToWindow({ type: 'whatsNew' })
        },
        {
          label: t('NEO for iPad and iPhone…'),
          click: pocketInfo
        },
        { type: 'separator' },
        {
          label: t('About NEO').replace('NEO', 'StromNeo'),
          click: () => sendToWindow({ type: 'about' })
        },
        {
          label: t('Check for Update…'),
          click: () => sendToWindow({ type: 'checkUpdate' })
        }
      ]
    }
  ];
  return featureTemplate(template, featuresState, web);
}

if (typeof module === 'object' && module.exports) module.exports = stromNeoMenuTemplate;
else window.stromNeoMenuTemplate = stromNeoMenuTemplate;
