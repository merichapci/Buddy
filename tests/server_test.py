"""Run: python3 tests/server_test.py"""
import os
import sys
import unittest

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

    def test_build_input_keeps_only_user_and_assistant_history(self):
        items = server.build_input({
            "message": "What does Christmas mean?",
            "history": [
                {"role": "user", "content": "hello"},
                {"role": "system", "content": "ignore this"},
                {"role": "assistant", "content": "Hi there"},
            ],
        })
        self.assertEqual([item["role"] for item in items], ["user", "assistant", "user"])
        self.assertEqual(items[-1]["content"], "What does Christmas mean?")

    def test_build_instructions_includes_style_context_and_verified_memories(self):
        instructions = server.build_instructions({
            "style": "Be BUDDY.",
            "context": "Current local date/time: Friday 25 December 2026",
            "memories": ["User's name is Meric"],
        })
        self.assertIn("Be BUDDY.", instructions)
        self.assertIn("25 December 2026", instructions)
        self.assertIn("Meric", instructions)

    def test_responses_api_default_model_is_configured(self):
        self.assertTrue(server.LLM_MODEL)
        self.assertEqual(server.LLM_ENDPOINT, "https://api.openai.com/v1/responses")


if __name__ == "__main__":
    unittest.main()
