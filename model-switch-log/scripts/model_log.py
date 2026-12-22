import json
import os
import sqlite3
import sys
from contextlib import closing
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_NAMES = {"opus": "opus", "sonnet": "sonnet", "haiku": "haiku"}
SCHEMA = """
create table if not exists models (family text primary key, name text not null);
create table if not exists switches (
    day text, session text, kind text, from_model text, to_model text,
    unique (day, session, kind, from_model, to_model));
create table if not exists usage (
    message_id text primary key, day text, session text, model text,
    input integer, output integer, cache_read integer, cache_write integer);
"""
REFUSAL_SUBTYPES = {"model_refusal_fallback": "switched", "model_refusal_no_fallback": "refused"}
TOKEN_FIELDS = ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")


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


def switch_row(day, session, kind, source, target):
    return (day or "unknown-date", str(session or "unknown")[:8], kind, source or "?", target or "-")


def save_switch(connection, row):
    connection.execute("insert or ignore into switches values (?, ?, ?, ?, ?)", row)


def record_switch(settings, stream, timestamp):
    event = json.load(stream)
    row = switch_row(
        timestamp[:10], event.get("session_id"), event.get("source") or "unknown",
        event.get("from_model"), event.get("to_model"))
    with connect(settings) as connection, connection:
        save_switch(connection, row)


def switch_events(record, message):
    subtype = record.get("subtype")
    if record.get("type") == "system" and subtype in REFUSAL_SUBTYPES:
        yield (
            REFUSAL_SUBTYPES[subtype],
            record.get("originalModel") or record.get("original_model"),
            record.get("fallbackModel") or record.get("fallback_model"))
    content = message.get("content")
    for block in content if isinstance(content, list) else []:
        if isinstance(block, dict) and block.get("type") == "fallback":
            yield ("switched", (block.get("from") or {}).get("model"), (block.get("to") or {}).get("model"))
    if message.get("stop_reason") == "refusal":
        yield ("refused", message.get("model"), None)


def usage_row(record, message, day):
    usage = message.get("usage")
    if record.get("type") != "assistant" or not usage or not message.get("id"):
        return None
    counts = tuple(usage.get(field) or 0 for field in TOKEN_FIELDS)
    return (message["id"], day, str(record.get("sessionId", "unknown"))[:8], message.get("model"), *counts)


def save_record(connection, record):
    message = record.get("message") if isinstance(record.get("message"), dict) else {}
    day = str(record.get("timestamp") or "")[:10]
    row = usage_row(record, message, day)
    if row and row[3] != "<synthetic>":
        connection.execute("insert or replace into usage values (?, ?, ?, ?, ?, ?, ?, ?)", row)
    if record.get("type") in ("system", "assistant"):
        for event in switch_events(record, message):
            save_switch(connection, switch_row(day, record.get("sessionId"), *event))


def collect(settings, root):
    files = sorted(Path(root).rglob("*.jsonl"))
    with connect(settings) as connection, connection:
        for path in files:
            with path.open(errors="ignore") as lines:
                for line in lines:
                    try:
                        save_record(connection, json.loads(line))
                    except (ValueError, AttributeError, TypeError, sqlite3.InterfaceError):
                        continue
    return len(files)


def switches(settings):
    with connect(settings) as connection:
        return connection.execute("select * from switches order by day, session, kind").fetchall()


def token_totals(settings):
    query = """select model, count(*), sum(input), sum(output), sum(cache_read), sum(cache_write)
        from usage group by model order by sum(output) desc"""
    with connect(settings) as connection:
        return connection.execute(query).fetchall()


def report(settings, root):
    print(f"files scanned: {collect(settings, root)}")
    found = switches(settings)
    print(f"switch events: {len(found)}")
    for row in found:
        print("  ".join(row))
    print("model  replies  input  output  cache_read  cache_write")
    for row in token_totals(settings):
        print("  ".join(str(value) for value in row))


def main(arguments, env):
    settings = load_settings(env)
    command, *rest = arguments or ["report"]
    if command == "hook":
        record_switch(settings, sys.stdin, datetime.now(timezone.utc).isoformat())
    elif command == "session":
        line = session_line(settings)
        if line:
            print(line)
    elif command == "names":
        for family, name in names(settings).items():
            print(f"{family}={name}")
    elif command == "set" and len(rest) == 2 and rest[0] in DEFAULT_NAMES:
        save_name(settings, *rest)
    elif command == "report":
        report(settings, rest[0] if rest else Path(env.get("HOME") or Path.home()) / ".claude/projects")
    else:
        sys.exit("usage: model_log.py [report [folder] | names | set opus|sonnet|haiku NAME | session | hook]")


if __name__ == "__main__":
    main(sys.argv[1:], os.environ)
