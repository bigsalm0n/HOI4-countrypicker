"""Browser regression tests. Run with Python, Playwright and Chrome (see README)."""
from pathlib import Path
import unittest

from playwright.sync_api import sync_playwright


class PickerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.api = sync_playwright().start()
        cls.browser = cls.api.chromium.launch(channel="chrome")

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.api.stop()

    def setUp(self):
        self.errors = []
        self.page = self.browser.new_page(reduced_motion="reduce", offline=True)
        self.page.set_default_timeout(4000)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.goto((Path(__file__).resolve().parents[1] / "index.html").as_uri())
        self.page.click("#sound-btn")

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors, [])

    def pool(self):
        return set(self.page.locator(".target-label").evaluate_all(
            "labels => labels.map(label => label.firstChild.textContent)"
        ))

    def enlist(self, name):
        self.page.fill("#new-player-name", name)
        self.page.press("#new-player-name", "Enter")

    def add_country(self, name):
        self.page.click("#custom-btn")
        self.page.fill("#new-country-name", name)
        self.page.fill("#new-country-code", "GB")
        self.page.click("#add-country-btn")

    def test_catalogues_and_isolated_settings(self):
        p = self.page
        original = self.pool()
        self.assertIn("Germany (Monarchy)", original)
        p.fill("#country-search", "andorr")
        self.assertEqual(self.pool(), {"Andorra"})
        self.assertEqual(int(p.inner_text("#country-count")), len(original))
        p.click('[aria-label="Remove Andorra"]')
        p.fill("#country-search", "")
        p.click('[data-tier="easy"]')
        self.add_country("Custom")
        filtered = self.pool()
        self.assertNotIn("Germany (Monarchy)", filtered)
        self.assertIn("Custom", filtered)
        for key, sample in [("millennium", "North Korea"), ("kaiserreich", "Union of Britain")]:
            p.select_option("#mod-select", key)
            self.assertIn(sample, self.pool())
            self.assertNotIn("Custom", self.pool())
            self.assertFalse(p.is_visible("#dlc-btn"))
        p.select_option("#game-select", "eu4")
        self.assertIn("Muscovy", self.pool())
        self.assertFalse(p.is_visible("#mod-select"))
        p.select_option("#game-select", "hoi4")
        self.assertIn("Union of Britain", self.pool())
        p.select_option("#mod-select", "r56")
        self.assertEqual(self.pool(), filtered)
        p.click("[data-all]")
        self.assertNotIn("Andorra", self.pool())
        p.click("#restore-btn")
        self.assertEqual(self.pool(), original | {"Custom"})
        p.click('[aria-label="Remove Custom"]')
        self.assertEqual(self.pool(), original)

    def test_vanilla_focus_trees(self):
        p = self.page
        p.select_option("#mod-select", "vanilla")
        base = self.pool()
        self.assertTrue({"Germany", "Mexico", "Finland", "Romania", "Czechoslovakia"} <= base)
        additions = {
            "lar": {"Portugal", "Spain"},
            "bftb": {"Turkey", "Bulgaria", "Greece"},
            "nsb": {"Latvia", "Lithuania", "Estonia"},
            "bba": {"Switzerland", "Ethiopia", "Sultanate of Aussa"},
            "aat": {"Iceland", "Norway", "Denmark", "Sweden"},
            "toa": {"Argentina", "Brazil", "Chile", "Uruguay", "Paraguay"},
            "gd": {"Albania", "Austria", "Belgium", "Belgian Congo"},
            "goe": {"Afghanistan", "Iran", "Iraq"},
            "ncns": {"Philippines", "Guangdong Clique", "Hebei-Chahar",
                     "Northeastern Army", "Shandong Clique", "Sichuan Clique"},
            "pfot": set(),
            "taog": {"Siam", "Dutch East Indies"},
            "ttbe": set(),
        }
        self.assertFalse(base & set.union(*additions.values()))
        p.click("#dlc-btn")
        self.assertEqual(p.locator("#dlc-options input").count(), len(additions))
        for key, countries in additions.items():
            box = p.locator(f'#dlc-options input[value="{key}"]')
            box.check()
            self.assertEqual(self.pool(), base | countries)
            self.assertIn(box.locator("..").inner_text().splitlines()[0],
                          p.locator(".target-label small").all_text_contents())
            box.uncheck()
            self.assertEqual(self.pool(), base)
        p.click("#all-dlc")
        p.click("#dlc-dialog .primary")
        all_countries = base.union(*additions.values())
        self.assertEqual(self.pool(), all_countries)
        self.assertEqual(len(all_countries), p.locator(".target-row").count())
        p.click('[data-tier="hard"]')
        p.select_option("#mod-select", "millennium")
        p.select_option("#mod-select", "vanilla")
        self.assertNotIn("Estonia", self.pool())
        self.assertIn("Spain", self.pool())
        p.click("[data-all]")
        self.assertEqual(self.pool(), all_countries)
        p.click("#dlc-btn")
        p.click("#base-only")
        self.assertEqual(self.pool(), base)

    def test_veto_restart_and_exhaustion(self):
        p = self.page
        p.click("#start-btn")
        self.assertTrue(p.is_visible("#setup-error"))
        self.enlist("A")
        self.enlist("a")
        self.assertTrue(p.is_visible("#setup-error"))
        self.enlist("constructor")
        for tier in ("easy", "medium", "hard"):
            p.click(f'[data-tier="{tier}"]')
        for name in ("First", "Second", "Third"):
            self.add_country(name)
        p.click("#start-btn")
        self.assertTrue(p.is_visible("#setup-error"))
        p.fill("#picks-input", "1")
        p.click("#start-btn")
        p.click("#spin-order-btn")
        order = p.locator(".order-name").all_text_contents()
        self.assertEqual(set(order), {"A", "constructor"})
        p.click("#to-country-phase-btn")
        cards = p.locator(".crate")
        self.assertEqual(cards.count(), 3)
        cards.nth(0).click()
        cards.nth(1).click()
        self.assertTrue(p.is_visible("#complete-draft-btn"))
        cards.nth(0).click()
        rejected = p.inner_text("#selected-pick span").splitlines()[0]
        p.click("#veto-btn")
        self.assertIn(order[0], p.inner_text(".turn-name"))
        self.assertFalse(p.is_visible("#complete-draft-btn"))
        cards.nth(2).click()
        self.assertTrue(p.is_disabled("#veto-btn"))
        p.click("#complete-draft-btn")
        self.assertEqual(p.locator(".summary-row").count(), 2)
        self.assertNotIn(rejected, p.locator(".summary-row span").all_text_contents())
        p.click("#restart-btn")
        self.assertEqual(self.pool(), {"First", "Second", "Third"})
        self.assertEqual(p.inner_text("#recruit-count"), "2")

    def test_solo_vanilla_draft_on_mobile(self):
        p = self.page
        p.set_viewport_size({"width": 390, "height": 844})
        p.select_option("#mod-select", "vanilla")
        p.click("#dlc-btn")
        p.check('#dlc-options input[value="lar"]')
        p.click("#dlc-dialog .primary")
        p.click('[data-tier="medium"]')
        p.click('[data-tier="hard"]')
        self.assertIn("Spain", self.pool())
        self.assertNotIn("Portugal", self.pool())
        expected = self.pool()
        p.fill("#country-search", "Spain")
        self.enlist("Solo")
        p.click("#start-btn")
        self.assertFalse(p.is_visible("#spin-order-btn"))
        p.click("#to-country-phase-btn")
        self.assertEqual(p.locator(".crate").count(), len(expected))
        self.assertEqual(set(p.evaluate("state.draft.cratePool.map(c => c.name)")), expected)
        for card in p.locator(".crate").all()[-3:]:
            card.click()
        p.click("#complete-draft-btn")
        self.assertTrue(set(p.locator(".summary-row span").all_text_contents()) <= expected)
        self.assertEqual(p.locator(".summary-row").count(), 3)

    def test_offline_flags_and_layout(self):
        p = self.page
        for key in ("r56", "millennium", "kaiserreich", "vanilla", "eu4"):
            if key == "eu4":
                p.select_option("#game-select", key)
            else:
                p.select_option("#mod-select", key)
            if key == "vanilla":
                p.click("#dlc-btn")
                p.click("#all-dlc")
                p.click("#dlc-dialog .primary")
            self.assertEqual(len(self.pool()), p.locator(".target-row").count())
            p.wait_for_function("Array.from(document.images).every(i => i.complete && i.naturalWidth)")
            for w in (320, 390, 901, 1024, 1440):
                p.set_viewport_size({"width": w, "height": 800})
                self.assertTrue(p.evaluate("""() => document.body.scrollWidth <= innerWidth &&
                    [...document.querySelectorAll('.target-label')].every(label =>
                        label.clientHeight <= label.parentElement.clientHeight)"""), (key, w))


if __name__ == "__main__":
    unittest.main()
