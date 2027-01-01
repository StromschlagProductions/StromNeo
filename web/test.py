"""Run with Playwright and local Chromium against the built site or a Pages URL."""
import re
import time
import os
import shutil
import zipfile
from playwright.sync_api import sync_playwright

url = os.environ.get('STROMNEO_URL', 'http://127.0.0.1:4186/StromNeo/')
sample = 'Der Pudding war noch warm. Zzqwizz.'
errors = []


def until(page, expression, timeout=20000):
    limit = time.monotonic() + timeout / 1000
    while not page.evaluate(expression):
        assert time.monotonic() < limit, (expression, errors, page.inner_text('body')[:500])
        page.wait_for_timeout(100)


def new_page(browser):
    context = browser.new_context(viewport={'width': 1360, 'height': 860}, locale='de-DE')
    page = context.new_page()
    page.set_default_timeout(20000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda e: print(e.text[:180]) if e.type == 'error' else None)
    assert page.goto(url).ok
    assert page.evaluate('isSecureContext')
    page.fill('#fr-name', 'Test')
    page.locator('.fr-choice').first.click()
    page.click('#fr-done')
    until(page, 'library.firstRunDone')
    until(page, 'navigator.serviceWorker.getRegistration().then(r => !!r?.active)', timeout=90000)
    return page


def menu(page, title, *items):
    page.get_by_role('menuitem', name=title, exact=True).click()
    for depth, item in enumerate(items):
        panel = page.locator('.app-menu-panel').nth(depth)
        panel.locator('button span').filter(has_text=re.compile('^(?:✓ )?' + re.escape(item) + '$')).click()


def file_menu(page, action):
    menu(page, 'Datei', action)


def test_menu(page):
    assert page.locator('#app-menu-items button').all_inner_texts() == [
        'Datei', 'Bearbeiten', 'Format', 'Darstellung', 'Hilfe']
    for label, style in [('Aus', 'none'), ('Science-Fiction', 'scifi'),
                         ('Literarisch', 'literary'), ('Fantasy', 'fantasy')]:
        menu(page, 'Format', 'Initialenstil', label)
        until(page, f"library.fonts.dropcap === '{style}'")
        assert page.evaluate("document.body.classList.contains('no-dropcap')") == (style == 'none')
        assert page.evaluate("""async() => (await neo.readMenu()).find(i => i.label==='Format')
          .submenu.find(i => i.label==='Initialenstil').submenu.filter(i=>i.checked).map(i=>i.label)""") == [label]
    until(page, "!!document.querySelector('.chapter-body.has-cap')")
    menu(page, 'Format', 'Textschrift', 'Jost')
    until(page, "library.fonts.body==='Jost'")
    menu(page, 'Format', 'Textschrift', 'Charter ITC Std')
    file_menu(page, 'Optionen…')
    for feature in ['formatting', 'pages', 'focus', 'exports', 'poetry', 'penNames']:
        page.locator(f'[data-opt="feature:{feature}"]').check()
    page.click('.options-modal .m-ok')
    page.evaluate('focusChapterStart(book.chapterOrder[0])')
    menu(page, 'Format', 'Absatz ausrichten', 'Zentriert')
    until(page, "document.querySelector('.chapter-body p').style.textAlign==='center'")
    menu(page, 'Format', 'Absatz ausrichten', 'Links')
    until(page, "document.querySelector('.chapter-body p').style.textAlign===''")
    menu(page, 'Format', 'Seitenbreite', 'Breit')
    menu(page, 'Format', 'Seiten anzeigen')
    menu(page, 'Format', 'Zwei Seiten nebeneinander')
    until(page, 'pagedEnabled && twoPageEnabled')
    menu(page, 'Format', 'Zwei Seiten nebeneinander')
    menu(page, 'Format', 'Seiten anzeigen')
    menu(page, 'Darstellung', 'Fokusmodus', 'Satz')
    until(page, "focusLevel==='sentence'")
    menu(page, 'Darstellung', 'Fokusmodus', 'Aus')
    menu(page, 'Darstellung', 'Hellere Oberfläche')
    page.keyboard.press('Control+f')
    page.wait_for_selector('#search-input')
    page.keyboard.press('Escape')
    page.wait_for_selector('#search-input', state='hidden')
    assert page.evaluate('!!book')
    page.evaluate('library.uiZoom=3; applyFonts()')
    menu(page, 'Format', 'Initialenstil', 'Aus')
    until(page, "document.body.classList.contains('no-dropcap')")
    menu(page, 'Format', 'Initialenstil', 'Fantasy')
    until(page, "!!document.querySelector('.chapter-body.has-cap')")
    page.click('[data-ui-step="0"]')
    print('All four initial styles, fonts, selection, pages, focus and search verified')


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
    page = new_page(browser)
    # Check Chrome's resolved identity, not just the raw manifest strings.
    session = page.context.new_cdp_session(page)
    session.send('Page.enable')
    manifest = session.send('Page.getAppManifest')['manifest']
    expected = page.evaluate("location.origin + '/StromNeo/'")
    assert manifest['id'] == manifest['startUrl'] == manifest['scope'] == expected, manifest
    session.detach()
    print('Service worker active', page.url)
    page.evaluate('createBookOnShelf(library.shelves[0])')
    until(page, '!!book')
    page.evaluate("addEntry(0,'chapter')")
    page.wait_for_selector('.chapter-body')
    page.evaluate('focusChapterStart(book.chapterOrder[0])')
    page.keyboard.insert_text(sample)
    until(page, "Array.from(CSS.highlights.get('neo-spell')||[]).some(r => r.toString()==='Zzqwizz')")
    test_menu(page)
    page.keyboard.press('Control+s')
    page.evaluate('snapChain')
    until(page, "neo.snapshotList(book.id).then(s=>s.length>0)")
    until(page, 'neo.readChapter(book.id,book.chapterOrder[0]).then(x=>x.includes("Pudding"))')
    original = page.evaluate('book.id')
    second = page.context.new_page()
    second.goto(url)
    second.wait_for_selector('.web-failure')
    assert 'schon geöffnet' in second.inner_text('.web-failure')
    second.close()
    page.context.set_offline(True)
    page.reload()
    until(page, '!!library?.firstRunDone')
    page.evaluate('openBook(library.shelves[0].bookIds[0])')
    page.wait_for_selector('.chapter-body')
    assert sample in page.inner_text('.chapter-body')
    assert page.evaluate("library.fonts.dropcap==='fantasy' && library.fonts.body==='Charter ITC Std' && library.pageWidth==='wide'")
    assert page.evaluate("featureOn('focus') && featureOn('exports')")
    print('Offline reload and persistence verified')
    with page.expect_download() as dl:
        menu(page, 'Datei', 'Exportieren', 'Word (.docx)')
    word = dl.value.path()
    assert sample.encode() in zipfile.ZipFile(word).read('word/document.xml')
    with page.expect_download() as dl:
        file_menu(page, 'Buch sichern …')
    backup = dl.value.path()
    assert sample in backup.read_text()
    menu(page, 'Darstellung', 'Seite', 'StromSkript Dunkel')
    page.click('[data-ui-step="1"]')
    assert page.evaluate("document.body.classList.contains('stromscript-dark')")
    assert page.inner_text('#app-ui-percent') != '100%'
    page.evaluate("""() => {
      const p=document.querySelector('.chapter-body p').firstChild;
      p.parentElement.scrollIntoView({block:'center',behavior:'instant'});
      const r=new Range(); r.setStart(p,6); r.setEnd(p,7);
      const b=r.getBoundingClientRect();
      p.parentElement.dispatchEvent(new MouseEvent('contextmenu',
        {bubbles:true,cancelable:true,clientX:b.x+2,clientY:b.y+4}));
    }""")
    page.click('[data-action="synonyms"]')
    page.wait_for_selector('.syn-results section')
    page.click('.syn-close')
    print('Offline synonyms, interface scaling, theme and DOCX verified')
    for label, ext in [('Markdown (.md)', '.md'), ('Webseite (.html)', '.html'), ('EPUB (.epub)', '.epub')]:
        with page.expect_download() as exported:
            menu(page, 'Datei', 'Exportieren', label)
        assert exported.value.suggested_filename.endswith(ext)
        if ext == '.epub':
            with zipfile.ZipFile(exported.value.path()) as epub:
                assert any(b'Pudding' in epub.read(name) for name in epub.namelist() if name.endswith('.xhtml'))
        else:
            assert b'Pudding' in exported.value.path().read_bytes()
    menu(page, 'Hilfe', 'Über StromNeo')
    page.wait_for_selector('.about-version')
    assert 'Web' in page.inner_text('.about-version')
    page.click('.modal .m-ok')
    file_menu(page, 'Optionen…')
    with page.expect_navigation():
        page.select_option('[data-opt="uiLanguage"]', 'en')
    page.wait_for_selector('.chapter-body')
    assert page.evaluate('book.id') == original
    assert page.get_by_role('menuitem', name='File', exact=True).is_visible()
    assert sample in page.inner_text('.chapter-body')
    menu(page, 'File', 'Bookshelf')
    until(page, '!book')
    page.locator('#shelves .book[data-book-id]').first.click(button='right')
    page.get_by_role('menuitem', name='Duplicate', exact=True).click()
    until(page, 'library.shelves[0].bookIds.length===2')
    assert page.evaluate('neo.listBooks().then(items=>items.length)') == 2
    print('Additional exports, help, language switching and duplication verified')
    other = new_page(browser)
    other.on('dialog', lambda d: d.accept())
    with other.expect_file_chooser() as chooser:
        file_menu(other, 'Sicherung öffnen …')
    chooser.value.set_files({'name':'test.stromneo','mimeType':'application/json','buffer':backup.read_bytes()})
    until(other, 'library.shelves[0].bookIds.length===1')
    assert original != other.evaluate('library.shelves[0].bookIds[0]')
    with other.expect_file_chooser() as chooser:
        other.click('#import-btn')
    chooser.value.set_files({'name':'test.docx','mimeType':'application/octet-stream','buffer':word.read_bytes()})
    until(other, 'library.shelves[0].bookIds.length===2')
    books = other.evaluate("""async() => Promise.all((await neo.listBooks()).map(async m =>
        (await Promise.all(m.chapterOrder.map(ch=>neo.readChapter(m.id,ch)))).join('')))""")
    assert len(books) == 2 and all(sample in text for text in books)
    assert not errors, errors
    print('Restore to clean profile and Word re-import verified')
    browser.close()
