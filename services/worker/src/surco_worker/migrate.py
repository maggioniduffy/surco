"""Apply ordered SQL files once per database, one transaction per file."""

import os
from pathlib import Path

import psycopg


def migrate(directory: Path) -> None:
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)"
        )
        for path in sorted(directory.glob("*.sql")):
            with db.transaction():
                inserted = db.execute(
                    "INSERT INTO schema_migrations VALUES (%s) ON CONFLICT DO NOTHING",
                    (path.name,),
                )
                if inserted.rowcount:
                    db.execute(path.read_text(encoding="utf-8"))
                    print(f"Applied {path.name}")


if __name__ == "__main__":
    migrate(Path("infra/db"))
