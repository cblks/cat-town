"""Local-only mobile PWA smoke test. Build dist first with npm run build.

Needs Python Playwright and Google Chrome or Playwright WebKit.
Use CAT_TOWN_FIXTURES to point at an alternative folder of disposable JPEGs.
The test uses isolated browser contexts, its own local server and a fresh temporary
data store. No accounts, deployed websites or existing app data are required.
"""
import json
import os
import subprocess
import tempfile
import zipfile
from contextlib import contextmanager, ExitStack
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SAMPLES = Path(os.environ.get("CAT_TOWN_FIXTURES", ROOT / "test" / "fixtures"))
BASE = "http://127.0.0.1:4195/"
PASSWORD = "demo-cream"
NEW_PASSWORD = "demo-peach"
ADMIN = "local-sample-test-admin-4195"
NAME = "小橘同学"


@contextmanager
def serve(folder):
    env = dict(os.environ, PORT="4195", HOST="127.0.0.1",
               CAT_TOWN_DATA_DIR=str(folder / "data"), CAT_TOWN_ADMIN=ADMIN)
    server = subprocess.Popen(["node", "scripts/serve.mjs"], cwd=ROOT, env=env,
                              stdout=subprocess.PIPE)
    try:
        assert BASE.encode() in server.stdout.readline(), "Test server failed to start"
        yield server
    finally:
        if server.poll() is None:
            server.terminate()
        server.wait(timeout=10)
        server.stdout.close()


def page_for(browser, width, height, errors):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  has_touch=True, is_mobile=True, locale="zh-CN",
                                  reduced_motion="reduce", accept_downloads=True)
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(7000)
    page.goto(BASE)
    page.wait_for_selector("#app main, #app .nothing")
    assert page.locator("#app main").count(), page.locator("#app").inner_text()
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    return page


def click(page, selector):
    # Use real touch actions. Controls obscured by a sheet or navbar must fail.
    page.locator(selector).first.tap()
    page.locator('#app[aria-busy="true"]').wait_for(state="detached", timeout=18000)


def act(page, action):
    condition = "^=" if action.endswith((":", "/")) else "="
    click(page, f'button[data-do{condition}"{action}"]')


def fill(page, **values):
    for name, value in values.items():
        page.locator(f'[name="{name}"]:visible').fill(value)


def submit(page, kind):
    click(page, f'[data-form="{kind}"] button[type="submit"],[data-form="{kind}"] button:not([type])')


def sample(page, *ids):
    inputs=[SAMPLES / f"{i}.jpg" for i in ids]
    if os.environ.get("TEST_WEBKIT"):
        # Use file payloads instead of Windows virtual drive paths.
        inputs=[{"name":p.name,"mimeType":"image/jpeg","buffer":p.read_bytes()} for p in inputs]
    page.locator("#files").set_input_files(inputs)
    expect(page.locator("#previews .picked")).to_have_count(len(ids))


def width_check(page):
    assert page.evaluate("""() => {
      let el=document.querySelector('main')
      return el.scrollWidth<=el.clientWidth+1
    }"""), f"Horizontal overflow on {page.url}"


def profile(page, count):
    expect(page.locator(".profile h2")).to_contain_text(NAME)
    expect(page.locator(".profile .counts b").first).to_have_text(str(count))
    width_check(page)


def register(page):
    expect(page.locator(".welcome")).to_be_visible()
    night = page.locator("html").get_attribute("class")
    click(page, ".skyButton")
    assert (page.locator("html").get_attribute("class") or "") != (night or "")
    click(page, ".skyButton")
    click(page, ".showerButton")
    expect(page.locator(".town.showers")).to_have_count(1)
    click(page, ".showerButton")
    act(page, "go:join")
    width_check(page)
    sample(page, 11)
    fill(page, name=NAME, password=PASSWORD, breed="橘猫", bio="一只会晒太阳的小猫",
         birthday="2023-05-20")
    act(page, "tag:干饭王")
    click(page, 'label.forest')
    submit(page, "createCat")
    profile(page, 1)
    expect(page.locator(".profile.forest")).to_be_visible()
    expect(page.locator(".tags")).to_contain_text("干饭王")
    cat_link = page.url
    page.reload()
    profile(page, 1)
    act(page, "catMenu:")
    act(page, "go:edit/")
    fill(page, bio="周末喜欢打瞌睡。")
    submit(page, "editCat")
    expect(page.locator(".profile")).to_contain_text("周末喜欢打瞌睡。")
    return cat_link


def upload(page):
    act(page, "go:new/")
    sample(page, 10, 19, 11)
    act(page, "removeFile:2")
    expect(page.locator(".picked")).to_have_count(2)
    fill(page, title="今天适合晒太阳", date="2024-05-15", text="打个滚", album="家里的日常")
    submit(page, "addPost")
    profile(page, 3)
    expect(page.locator(".grid button")).to_have_count(3)
    act(page, "tab:1")
    expect(page.locator(".timeItem")).to_have_count(3)
    act(page, "tab:2")
    click(page, ".albums button:has-text('家里的日常')")
    expect(page.locator(".grid button")).to_have_count(2)
    act(page, "tab:3")
    page.locator("#month").select_option("2024-05")
    act(page, "day:2024-05-15")
    expect(page.locator("#sheet .grid button")).to_have_count(2)
    click(page, "#sheet .grid button")
    expect(page.locator(".postName h2")).to_have_text("今天适合晒太阳")
    act(page, "postMenu:")
    act(page, "go:editPost/")
    fill(page, title="在沙发上打个滚", text="今天也要开开心心", date="2024-05-16")
    submit(page, "editPost")
    expect(page.locator(".postName h2")).to_have_text("在沙发上打个滚")
    expect(page.locator(".detailBody")).to_contain_text("2024 年 05 月 16 日")
    width_check(page)
    act(page, "zoom:")
    image = page.locator(".viewer img")
    first = image.get_attribute("src")
    act(page, "step:1")
    expect(image).not_to_have_attribute("src", first)
    act(page, "close")
    return page.url


def visit(page, cat_link, photo_link):
    expect(page.locator(".tile")).to_have_count(3)
    act(page, "go:directory")
    page.locator("#search").fill("0001")
    click(page, "#found .catRow")
    profile(page, 3)
    assert page.url == cat_link
    expect(page.locator(".claim")).to_be_visible()
    act(page, "favorite:")
    page.goto(photo_link)
    expect(page.locator(".postName h2")).to_have_text("在沙发上打个滚")
    act(page, "fish:")
    act(page, "fish:")
    expect(page.locator(".fish")).to_have_text("1")
    act(page, "save:")
    fill(page, nick="阿橙", text="这个姿势太可爱了 <3")
    submit(page, "comment")
    expect(page.locator(".comment p")).to_have_text("这个姿势太可爱了 <3")
    page.reload()
    expect(page.locator(".fish")).to_have_text("1")
    expect(page.locator(".comment p")).to_have_text("这个姿势太可爱了 <3")
    expect(page.locator('[name="nick"]')).to_have_value("阿橙")
    act(page, "postMenu:")
    expect(page.locator("#sheet .danger")).to_have_count(0)
    act(page, "report:")
    fill(page, reason="本地自测，请忽略")
    submit(page, "report")
    expect(page.locator("#sheet")).not_to_be_visible()
    page.goto(BASE + "#saved")
    expect(page.locator(".tile")).to_have_count(1)
    expect(page.locator(".residents button")).to_have_count(1)
    click(page, ".residents button")
    click(page, ".claim")
    fill(page, password="incorrect-test")
    submit(page, "login")
    expect(page.locator("#sheet .error")).to_contain_text("管理密码不正确")
    fill(page, password=PASSWORD)
    submit(page, "login")
    profile(page, 3)
    expect(page.locator(".claim")).to_have_count(0)
    expect(page.locator(".counts b").nth(1)).to_have_text("1")


def tiny_screen(page):
    page.set_viewport_size({"width": 320, "height": 568})
    page.goto(BASE)
    expect(page.locator(".tile")).to_have_count(3)
    width_check(page)
    act(page, "sort:1")
    expect(page.locator(".fish").first).to_have_text("1")
    act(page, "daily")
    daily = page.url
    width_check(page)
    page.goto(BASE)
    act(page, "daily")
    assert page.url == daily
    page.goto(BASE)
    act(page, "go:random")
    first = page.locator("img.big").get_attribute("src")
    act(page, "next")
    expect(page.locator("img.big")).not_to_have_attribute("src", first)
    width_check(page)
    page.set_viewport_size({"width": 390, "height": 844})


def exports(page, folder):
    act(page, "go:card/")
    page.wait_for_selector(".ct-ticket img[src]")
    for i in range(4):
        page.locator(".ct-tones button").nth(i).tap()
        page.wait_for_selector(".ct-actions a[download][href]")
        expect(page.locator(".ct-tones button").nth(i)).to_have_attribute("aria-pressed", "true")
    with page.expect_download() as download:
        click(page, ".ct-actions a")
    download.value.save_as(folder / "card.png")
    data = (folder / "card.png").read_bytes()
    assert data.startswith(b"\x89PNG") and int.from_bytes(data[16:20], "big") >= 990
    click(page, ".ct-passport header button")
    profile(page, 3)
    act(page, "catMenu:")
    act(page, "backup:")
    with page.expect_download() as download:
        click(page, ".ct-backup a")
    download.value.save_as(folder / "cat.zip")
    click(page, ".ct-close")
    with zipfile.ZipFile(folder / "cat.zip") as archive:
        assert archive.testzip() is None
        data = json.loads(archive.read("资料.json"))
        assert data["cat"]["name"] == NAME and len(data["posts"]) == 3
        assert PASSWORD not in str(data) and "token" not in str(data)
        assert "这个姿势太可爱了 &lt;3" in archive.read("打开相册.html").decode()
        for f in ["头像.jpg", *[p["image"] for p in data["posts"]]]:
            assert archive.read(f).startswith(b"\xff\xd8")


def offline(page, photo_link, server, reload_server):
    page.goto(photo_link)
    page.wait_for_function("""() => document.querySelector('img.big')?.naturalWidth > 0""")
    image = page.locator("img.big").get_attribute("src")
    assert "image=" in image
    # WebKit's emulated offline switch can interrupt the browser before a
    # service worker receives its navigation request. Stop the actual origin.
    webkit=os.environ.get("TEST_WEBKIT")
    if webkit:
        server.terminate()
        server.wait(timeout=10)
    else:
        page.context.set_offline(True)
    try:
        page.reload()
        expect(page.locator(".offline")).to_be_visible()
        expect(page.locator(".postName h2")).to_have_text("在沙发上打个滚")
        page.wait_for_function("""() => document.querySelector('img.big')?.naturalWidth > 0""")
        expect(page.locator("img.big")).to_have_attribute("src", image)
    finally:
        if webkit:
            reload_server()
        else:
            page.context.set_offline(False)
    click(page, ".offline")
    expect(page.locator(".offline")).to_have_count(0)


def review(page):
    page.goto(BASE + "#moderate")
    fill(page, adminKey=ADMIN)
    submit(page, "moderate")
    expect(page.locator(".report")).to_contain_text("本地自测，请忽略")
    act(page, "dismiss:0")
    expect(page.locator(".report")).to_have_count(0)
    act(page, "adminOut")


def remove(owner, guest, cat_link, photo_link):
    owner.goto(cat_link)
    act(owner, "catMenu:")
    act(owner, "change:")
    fill(owner, password=PASSWORD, newPassword=NEW_PASSWORD)
    submit(owner, "changePassword")
    profile(owner, 3)
    guest.goto(cat_link)
    act(guest, "catMenu:")
    act(guest, "go:edit/")
    fill(guest, bio="已失效的授权不应继续生效。")
    submit(guest, "editCat")
    expect(guest.locator("#sheet .error")).to_contain_text("管理权限已过期")
    guest.locator('#sheet [name="password"]').fill(NEW_PASSWORD)
    submit(guest, "login")
    profile(guest, 3)
    expect(guest.locator(".profile")).to_contain_text("周末喜欢打瞌睡。")
    guest.goto(photo_link)
    act(guest, "commentMenu:")
    act(guest, "remove:Comment:")
    act(guest, "delete:Comment:")
    expect(guest.locator(".comment")).to_have_count(0)
    act(guest, "postMenu:")
    act(guest, "remove:Post:")
    act(guest, "delete:Post:")
    profile(guest, 2)
    act(guest, "catMenu:")
    act(guest, "remove:Cat:")
    act(guest, "delete:Cat:")
    expect(guest.locator(".welcome")).to_be_visible()
    owner.goto(BASE)
    owner.reload()
    expect(owner.locator(".welcome")).to_be_visible()


def main():
    assert (ROOT / "dist/app.js").is_file(), "Run npm run build first"
    for n in [11, 10, 19]:
        assert (SAMPLES / f"{n}.jpg").is_file(), "Set CAT_TOWN_FIXTURES"
    errors = []
    with tempfile.TemporaryDirectory(prefix="town-mobile-") as root:
        folder = Path(root)
        with ExitStack() as stack, sync_playwright() as browser_api:
            server=stack.enter_context(serve(folder))
            browser = (browser_api.webkit.launch(headless=True) if os.environ.get("TEST_WEBKIT") else browser_api.chromium.launch(channel="chrome", headless=True))
            try:
                owner = page_for(browser, 390, 844, errors)
                cat_link = register(owner)
                print("PASS create, edit, reload, scene")
                photo_link = upload(owner)
                print("PASS multiple uploads, albums, calendar, edit, zoom")
                guest = page_for(browser, 768, 1024, errors)
                visit(guest, cat_link, photo_link)
                print("PASS visitor, discovery, fish, comments, report, favorites, reclaim")
                tiny_screen(owner)
                print("PASS 320px layout, popularity sort, daily pick and shuffle")
                exports(guest, folder)
                print("PASS PNG and ZIP downloads")
                offline(guest, photo_link, server, lambda: stack.enter_context(serve(folder)))
                print("PASS offline and reconnect")
                review(owner)
                print("PASS admin report review")
                remove(owner, guest, cat_link, photo_link)
                print("PASS password change, re-claim, comment/post/profile removal")
                assert not errors, errors
            finally:
                browser.close()


if __name__ == "__main__":
    main()
