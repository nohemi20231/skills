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


if __name__ == "__main__":
    unittest.main()
