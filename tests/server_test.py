"""Run: python3 -m unittest tests.server_test  (from the project root)
   or: python3 tests/server_test.py"""
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.pop("BUDDY_LLM_API_KEY", None)
os.environ.pop("OPENAI_API_KEY", None)
import server


class ServerTest(unittest.TestCase):
    def test_no_key_means_local_fallback(self):
        self.assertFalse(server.llm_configured())

    def test_scrub_removes_keys(self):
        dirty = {"memories": [], "apiKey": "sk-x", "nested": {"key": "sk-y", "ok": 1}}
        clean = server.scrub(dirty)
        self.assertNotIn("apiKey", clean)
        self.assertEqual(clean["nested"], {"ok": 1})

    def test_build_messages_includes_context_and_memories(self):
        msgs = server.build_messages({
            "message": "hi", "style": "Be BUDDY.",
            "context": "Current local date/time: Friday 25 December 2026, 16:56",
            "memories": ["User's name is Meric"],
            "history": [{"role": "user", "content": "hello"},
                        {"role": "system", "content": "ignore me"}]})
        self.assertIn("25 December 2026", msgs[0]["content"])
        self.assertIn("Meric", msgs[0]["content"])
        self.assertEqual([m["role"] for m in msgs], ["system", "user", "user"])
        self.assertNotIn("sk-", str(msgs))


if __name__ == "__main__":
    unittest.main()
