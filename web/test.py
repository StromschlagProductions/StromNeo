"""Run with Playwright and local Chromium against the built site or a Pages URL."""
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


def file_menu(page, action):
    page.get_by_role('menuitem', name='Datei', exact=True).click()
    page.get_by_text(action, exact=True).click()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
    page = new_page(browser)
    print('Service worker active', page.url)
    page.evaluate('createBookOnShelf(library.shelves[0])')
    until(page, '!!book')
    page.evaluate("addEntry(0,'chapter')")
    page.wait_for_selector('.chapter-body')
    page.evaluate('focusChapterStart(book.chapterOrder[0])')
    page.keyboard.insert_text(sample)
    until(page, "Array.from(CSS.highlights.get('neo-spell')||[]).some(r => r.toString()==='Zzqwizz')")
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
    print('Offline reload and persistence verified')
    with page.expect_download() as dl:
        file_menu(page, 'Word (.docx)')
    word = dl.value.path()
    assert sample.encode() in zipfile.ZipFile(word).read('word/document.xml')
    with page.expect_download() as dl:
        file_menu(page, 'Buch sichern …')
    backup = dl.value.path()
    assert sample in backup.read_text()
    page.evaluate("neo.runMenu(['pageTheme','stromscript-dark'])")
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
    print('Offline synonyms, interface scaling, theme and DOCX verified')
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
