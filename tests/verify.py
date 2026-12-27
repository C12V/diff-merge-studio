import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "index.html",
    "vercel.json",
    "css/diff.css",
    "js/myers.js",
    "js/merge3.js",
    "js/patch-export.js",
    "js/renderer.js",
    "js/app.js",
    "README.md",
    "LICENSE",
    ".gitignore",
]

FORBIDDEN_JS_PATTERNS = [
    r"\beval\s*\(",
    r"\bnew\s+Function\s*\(",
    r"\bdocument\.write\s*\(",
    r"javascript:",
    r"\.innerHTML\b",
    r"\.outerHTML\b",
    r"\.insertAdjacentHTML\b",
]

REQUIRED_SECURITY_HEADERS = {
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Cross-Origin-Opener-Policy",
    "Cross-Origin-Resource-Policy",
}


class DiffMergeStudioVerify(unittest.TestCase):
    def test_01_required_files_exist(self):
        for rel in REQUIRED_FILES:
            p = ROOT / rel
            self.assertTrue(p.is_file(), f"Missing required file: {rel}")
            self.assertGreater(p.stat().st_size, 0, f"Empty file: {rel}")

    def test_02_vercel_json_headers(self):
        data = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
        self.assertIn("headers", data)
        rules = data["headers"]
        self.assertTrue(len(rules) >= 1)
        hdrs = {h["key"]: h["value"] for h in rules[0]["headers"]}
        missing = REQUIRED_SECURITY_HEADERS - set(hdrs.keys())
        self.assertEqual(missing, set(), f"Missing headers: {missing}")
        self.assertIn("default-src 'self'", hdrs["Content-Security-Policy"])
        self.assertIn("script-src 'self'", hdrs["Content-Security-Policy"])
        self.assertEqual(hdrs["X-Frame-Options"], "DENY")
        self.assertEqual(hdrs["X-Content-Type-Options"], "nosniff")

    def test_03_html_local_refs_and_no_inline_scripts(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for match in re.finditer(r"<script\b([^>]*)>", html, re.IGNORECASE):
            attrs = match.group(1)
            self.assertIn("src=", attrs, "Inline <script> tag is forbidden")
            src = re.search(r'src=["\']([^"\']+)["\']', attrs).group(1)
            self.assertFalse(src.startswith(("http://", "https://", "//")), src)
            self.assertTrue((ROOT / src).is_file(), f"Missing script: {src}")

        for match in re.finditer(r'href=["\']([^"\']+)["\']', html, re.IGNORECASE):
            href = match.group(1)
            self.assertFalse(href.startswith(("http://", "https://", "//")), href)
            if not href.startswith("#"):
                self.assertTrue((ROOT / href).is_file(), f"Missing asset: {href}")

    def test_04_html_no_inline_event_handlers(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIsNone(
            re.search(r"\bon[a-z]+\s*=", html, re.IGNORECASE),
            "Inline on*= handler found in index.html",
        )

    def test_05_js_security_and_no_external_urls(self):
        for p in sorted((ROOT / "js").glob("*.js")):
            src = p.read_text(encoding="utf-8")
            for pat in FORBIDDEN_JS_PATTERNS:
                self.assertIsNone(
                    re.search(pat, src, re.IGNORECASE),
                    f"Forbidden pattern {pat} in {p.name}",
                )
            if p.name != "app.js":
                self.assertNotIn("http://", src, f"External http:// URL in {p.name}")
                self.assertNotIn("https://", src, f"External https:// URL in {p.name}")
            else:
                # Allow sample nginx config string literals inside SAMPLE_OLD/SAMPLE_NEW.
                stripped = src.replace("http://backend:3000", "").replace("http://backend:8080", "")
                self.assertNotIn("http://", stripped, "Unexpected http:// URL in app.js")
                self.assertNotIn("https://", stripped, "Unexpected https:// URL in app.js")

    def test_06_css_no_external_urls(self):
        css = (ROOT / "css/diff.css").read_text(encoding="utf-8")
        self.assertNotIn("http://", css)
        self.assertNotIn("https://", css)
        self.assertEqual(css.count("{"), css.count("}"), "Unbalanced braces in CSS")

    def test_07_js_brace_balance(self):
        str_re = re.compile(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|//[^\n]*")
        for p in sorted((ROOT / "js").glob("*.js")):
            src = str_re.sub("", p.read_text(encoding="utf-8"))
            self.assertEqual(src.count("{"), src.count("}"), f"Unbalanced {{}} in {p.name}")
            self.assertEqual(src.count("("), src.count(")"), f"Unbalanced () in {p.name}")

    def test_08_comment_density_under_limit(self):
        for p in sorted((ROOT / "js").glob("*.js")):
            lines = p.read_text(encoding="utf-8").splitlines()
            non_empty = [l.strip() for l in lines if l.strip()]
            comment_lines = [l for l in non_empty if l.startswith("//") or l.startswith("/*") or l.startswith("*")]
            ratio = len(comment_lines) / max(len(non_empty), 1)
            self.assertLess(ratio, 0.12, f"Comment density too high in {p.name}: {ratio:.2%}")

    def test_09_readme_no_emojis_and_covers_modes(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        emoji_re = re.compile(
            "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF]"
        )
        self.assertIsNone(emoji_re.search(readme), "Emoji found in README.md")
        self.assertIn("vercel.json", readme)
        self.assertIn("Split", readme)
        self.assertIn("Unified", readme)
        self.assertIn("Merge 3-Way", readme)
        self.assertIn(".patch", readme)

    def test_11_myers_algorithm_and_word_diff(self):
        src = (ROOT / "js/myers.js").read_text(encoding="utf-8")
        self.assertIn("myersEditScript", src)
        self.assertIn("backtrack", src)
        self.assertIn("Int32Array", src)
        self.assertIn("diffWords", src)
        self.assertIn("ignoreWhitespace", src)
        self.assertIn("ignoreCase", src)

    def test_12_merge3_logic_and_conflict_resolution(self):
        src = (ROOT / "js/merge3.js").read_text(encoding="utf-8")
        self.assertIn("merge3Way", src)
        self.assertIn("buildMergedText", src)
        self.assertIn("extractEdits", src)
        self.assertIn("local", src)
        self.assertIn("remote", src)
        self.assertIn("both", src)
        self.assertIn("<<<<<<< LOCAL", src)

    def test_13_unified_patch_header_format(self):
        src = (ROOT / "js/patch-export.js").read_text(encoding="utf-8")
        self.assertIn("generateUnifiedPatch", src)
        self.assertIn("'@@ -'", src)
        self.assertIn("'--- '", src)
        self.assertIn("'+++ '", src)
        self.assertIn("context", src)

    def test_14_renderer_safe_dom_and_minimap(self):
        src = (ROOT / "js/renderer.js").read_text(encoding="utf-8")
        self.assertIn("renderSplitView", src)
        self.assertIn("renderUnifiedView", src)
        self.assertIn("renderMinimap", src)
        self.assertIn("renderMerge3View", src)
        self.assertIn("replaceChildren", src)
        self.assertIn("textContent", src)
        self.assertIn("createElement", src)

    def test_15_file_reader_and_drag_drop_size_limit(self):
        src = (ROOT / "js/app.js").read_text(encoding="utf-8")
        self.assertIn("FileReader", src)
        self.assertIn("MAX_FILE_BYTES", src)
        self.assertIn("dragover", src)
        self.assertIn("drop", src)

    def test_16_license_gitignore_and_no_git(self):
        lic = (ROOT / "LICENSE").read_text(encoding="utf-8")
        self.assertIn("MIT License", lic)
        self.assertIn("2026 Carlos", lic)
        gi = (ROOT / ".gitignore").read_text(encoding="utf-8")
        self.assertIn("__pycache__/", gi)
        self.assertIn("*.pyc", gi)
        self.assertFalse((ROOT / ".git").exists(), ".git must not be initialized")


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(DiffMergeStudioVerify)
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(suite)
    sys.exit(0 if result.wasSuccessful() else 1)
