"""Sitenin sayfalarını denetler: iki dilin yapısı, bağlantılar, modüller ve güvenlik kuralı."""
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

import pytest

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
PAIRS = [("index.html", "en/index.html"), ("altyapi.html", "en/infrastructure.html")]
PAGES = [page for pair in PAIRS for page in pair]
MODULES = sorted((SITE / "js").glob("*.js"))
REPO_FILE = "https://github.com/Talha8273/Data_Platform/blob/main/"
TURKISH_ONLY = "latin-ext"


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = SITE / path
        self.tags = []
        self.inline_script = False
        self.feed(self.path.read_text())

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        self.inline_script |= tag == "script" and "src" not in dict(attrs)

    @property
    def ids(self):
        return [attrs["id"] for _, attrs in self.tags if "id" in attrs]

    @property
    def structure(self):
        return [(tag, attrs.get("id"), attrs.get("class"), attrs.get("name"), attrs.get("value"))
                for tag, attrs in self.tags if TURKISH_ONLY not in attrs.get("href", "")]


@pytest.mark.parametrize("turkish, english", PAIRS)
def test_languages_share_structure(turkish, english):
    assert Page(turkish).structure == Page(english).structure


@pytest.mark.parametrize("path", PAGES)
def test_ids_are_unique(path):
    ids = Page(path).ids
    assert len(ids) == len(set(ids))


@pytest.mark.parametrize("path", PAGES)
def test_links_point_to_existing_files(path):
    page = Page(path)
    for _, attrs in page.tags:
        for url in filter(None, (attrs.get("href"), attrs.get("src"))):
            if url.startswith(REPO_FILE):
                assert (ROOT / unquote(url.removeprefix(REPO_FILE))).is_file(), url
            elif not urlsplit(url).scheme:
                target = (page.path.parent / urlsplit(url).path) if urlsplit(url).path else page.path
                target = target / "index.html" if target.is_dir() else target
                assert target.is_file(), url
                if urlsplit(url).fragment:
                    assert urlsplit(url).fragment in Page(target.relative_to(SITE)).ids, url


@pytest.mark.parametrize("path", PAGES)
def test_content_security_policy(path):
    page = Page(path)
    policy = next(attrs["content"] for _, attrs in page.tags if attrs.get("http-equiv") == "Content-Security-Policy")
    rules = {rule.split()[0]: rule.split()[1:] for rule in policy.split(";")}
    assert rules["default-src"] == ["'none'"]
    assert all(source in ("'self'", "'none'") for sources in rules.values() for source in sources)
    assert not page.inline_script
    assert not [name for _, attrs in page.tags for name in attrs if name == "style" or name.startswith("on")]


@pytest.mark.parametrize("module", MODULES, ids=lambda module: module.name)
def test_module_imports_exist(module):
    for names, source in re.findall(r'^import \{ (.+?) \} from "\./(.+?)";$', module.read_text(), re.M):
        text = (SITE / "js" / source).read_text()
        exported = re.findall(r"^export (?:async )?(?:const|let|function) (\w+)", text, re.M)
        assert set(names.split(", ")) <= set(exported)


def test_every_module_is_used():
    text = "".join(path.read_text() for path in [*MODULES, *(SITE / page for page in PAGES)])
    assert [module.name for module in MODULES if f"/{module.name}\"" not in text] == []
