import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import model_log


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.env = {"HOME": str(self.folder)}

    def settings(self):
        return model_log.load_settings(self.env)

    def env_file(self, text):
        path = self.folder / "settings.env"
        path.write_text(text)
        self.env["MODEL_LOG_ENV"] = str(path)


class Names(Base):
    def test_no_env_file_gives_short_names_and_a_database_under_home(self):
        # given
        settings = self.settings()
        # when
        actual = (model_log.names(settings), settings.database)
        # then
        expected = (
            {"opus": "opus", "sonnet": "sonnet", "haiku": "haiku"},
            self.folder / ".local/share/model-switch-log/models.db",
        )
        self.assertEqual(actual, expected)

    def test_a_saved_name_is_read_back_from_the_database(self):
        # given
        model_log.save_name(self.settings(), "opus", "claude-opus-9")
        # when
        actual = model_log.names(self.settings())["opus"]
        # then
        expected = "claude-opus-9"
        self.assertEqual(actual, expected)

    def test_a_name_in_the_env_file_wins_over_the_database(self):
        # given
        model_log.save_name(self.settings(), "opus", "from-database")
        self.env_file("MODEL_OPUS=from-env-file\nMODEL_SONNET=\n")
        # when
        actual = model_log.names(self.settings())
        # then
        expected = {"opus": "from-env-file", "sonnet": "sonnet", "haiku": "haiku"}
        self.assertEqual(actual, expected)

    def test_session_line_is_empty_when_every_name_is_the_short_one(self):
        # given
        settings = self.settings()
        # when
        actual = model_log.session_line(settings)
        # then
        expected = ""
        self.assertEqual(actual, expected)

    def test_session_line_lists_only_the_changed_names(self):
        # given
        model_log.save_name(self.settings(), "sonnet", "claude-sonnet-9")
        # when
        actual = model_log.session_line(self.settings())
        # then
        expected = "Preferred models for agents: sonnet=claude-sonnet-9"
        self.assertEqual(actual, expected)


class Recording(Base):
    def transcript(self, *records):
        folder = self.folder / "projects" / "app"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "one.jsonl").write_text("\n".join(json.dumps(record) for record in records) + "\nnot json\n")
        return self.folder / "projects"

    def reply(self, message_id, output, **extra):
        usage = {"input_tokens": 10, "output_tokens": output, "cache_read_input_tokens": 5, "cache_creation_input_tokens": 2}
        message = {"id": message_id, "model": "model-a", "usage": usage, **extra}
        return {"type": "assistant", "timestamp": "2026-01-02T03:04:05Z", "sessionId": "s1", "message": message}

    def test_a_reply_written_on_several_lines_is_counted_once(self):
        # given
        root = self.transcript(self.reply("m1", 1), self.reply("m1", 7), self.reply("m2", 3))
        model_log.collect(self.settings(), root)
        model_log.collect(self.settings(), root)
        # when
        actual = model_log.token_totals(self.settings())
        # then
        expected = [("model-a", 2, 20, 10, 10, 4)]
        self.assertEqual(actual, expected)

    def test_a_switch_event_from_the_hook_is_saved(self):
        # given
        event = {"session_id": "abcdefgh123", "source": "auto", "from_model": "model-a", "to_model": "model-b"}
        model_log.record_switch(self.settings(), io.StringIO(json.dumps(event)), "2026-01-02T03:04:05+00:00")
        # when
        actual = model_log.switches(self.settings())
        # then
        expected = [("2026-01-02", "abcdefgh", "auto", "model-a", "model-b")]
        self.assertEqual(actual, expected)

    def test_a_refusal_found_in_a_transcript_is_saved_once(self):
        # given
        root = self.transcript(self.reply("m1", 1, stop_reason="refusal"))
        model_log.collect(self.settings(), root)
        model_log.collect(self.settings(), root)
        # when
        actual = model_log.switches(self.settings())
        # then
        expected = [("2026-01-02", "s1", "refused", "model-a", "-")]
        self.assertEqual(actual, expected)


if __name__ == "__main__":
    unittest.main()
