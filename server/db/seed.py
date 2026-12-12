"""Database seeding data and utilities."""

from collections import defaultdict
import json
import logging
from pathlib import Path
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from models.topic import Topic

logger = logging.getLogger("db.seed")

_TOPICS_JSON = Path(__file__).parent / "topics.json"


def _load_topics() -> list[dict]:
    with open(_TOPICS_JSON, encoding="utf-8") as f:
        return json.load(f)


# Public alias kept for backward-compat with services/topic.py
CURATED_TOPICS: list[dict] = _load_topics()


def seed_topics(db: Session) -> int:
    """Seeds any curated topics from topics.json missing from the DB and backfills field. Returns count inserted."""
    existing_rows = db.execute(
        select(Topic.id, Topic.exercise_type, Topic.title, Topic.field)
    ).all()
    existing_map = {(row.exercise_type, row.title): (row.id, row.field) for row in existing_rows}

    to_insert = []
    backfill_by_field: dict[str, list[int]] = defaultdict(list)
    for item in CURATED_TOPICS:
        ex_type = item.get("exercise_type", "timed_speaking")
        key = (ex_type, item["title"])
        if key not in existing_map:
            existing_map[key] = (-1, item.get("field"))
            payload = {k: v for k, v in item.items() if k != "exercise_type"}
            to_insert.append(Topic(exercise_type=ex_type, **payload))
        else:
            row_id, current_field = existing_map[key]
            target_field = item.get("field")
            if row_id > 0 and current_field is None and target_field:
                backfill_by_field[target_field].append(row_id)

    if to_insert or backfill_by_field:
        if to_insert:
            db.add_all(to_insert)
        for field_name, ids in backfill_by_field.items():
            db.execute(update(Topic).where(Topic.id.in_(ids)).values(field=field_name))
        db.commit()
        if to_insert:
            logger.info(f"Seeded {len(to_insert)} curated topics.")
    return len(to_insert)


def main() -> None:
    from db.session import SessionLocal

    with SessionLocal() as db:
        seeded = seed_topics(db)
        if seeded > 0:
            print(f"Successfully seeded {seeded} topics.")
        else:
            print("Topics table already seeded.")


if __name__ == "__main__":
    main()
