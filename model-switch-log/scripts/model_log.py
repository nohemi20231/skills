import os
import sqlite3
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path

DEFAULT_NAMES = {"opus": "opus", "sonnet": "sonnet", "haiku": "haiku"}
SCHEMA = "create table if not exists models (family text primary key, name text not null)"


@dataclass(frozen=True)
class Settings:
    database: Path
    overrides: dict


def read_env_file(path):
    if not path.is_file():
        return {}
    pairs = (line.split("=", 1) for line in path.read_text().splitlines() if "=" in line)
    return {key.strip(): value.strip().strip("\"'") for key, value in pairs}


def load_settings(env):
    home = Path(env.get("HOME") or Path.home())
    env_path = Path(env.get("MODEL_LOG_ENV") or home / ".config/model-switch-log/.env")
    values = {**read_env_file(env_path), **{key: value for key, value in env.items() if value}}
    database = values.get("MODEL_LOG_DB") or home / ".local/share/model-switch-log/models.db"
    overrides = {family: values.get(f"MODEL_{family.upper()}") for family in DEFAULT_NAMES}
    return Settings(Path(database).expanduser(), {family: name for family, name in overrides.items() if name})


def connect(settings):
    settings.database.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(settings.database, timeout=3)
    connection.executescript(SCHEMA)
    return closing(connection)


def names(settings):
    with connect(settings) as connection:
        saved = dict(connection.execute("select family, name from models"))
    return {**DEFAULT_NAMES, **saved, **settings.overrides}


def save_name(settings, family, name):
    with connect(settings) as connection, connection:
        connection.execute("insert or replace into models values (?, ?)", (family, name))


def session_line(settings):
    changed = [f"{family}={name}" for family, name in names(settings).items() if name != DEFAULT_NAMES.get(family)]
    return "Preferred models for agents: " + ", ".join(changed) if changed else ""


def record_switch(settings, stream, timestamp):
    return None


def collect(settings, root):
    return None


def switches(settings):
    return None


def token_totals(settings):
    return None
