"""Database seeding data and utilities."""

import json
import logging
from pathlib import Path
from sqlalchemy import func, select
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
    """Seeds any curated topics from topics.json missing from the DB. Returns count inserted."""
    existing_keys = set(
        db.execute(select(Topic.exercise_type, Topic.title)).all()
    )
    to_insert = []
    for item in CURATED_TOPICS:
        ex_type = item.get("exercise_type", "timed_speaking")
        key = (ex_type, item["title"])
        if key not in existing_keys:
            existing_keys.add(key)
            payload = {k: v for k, v in item.items() if k != "exercise_type"}
            to_insert.append(Topic(exercise_type=ex_type, **payload))
    if to_insert:
        db.add_all(to_insert)
        db.commit()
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
