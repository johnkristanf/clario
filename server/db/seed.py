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
    """Seeds curated topics if topics table is empty. Returns count of seeded topics."""
    count = db.scalar(select(func.count(Topic.id)))
    if count == 0:
        for item in CURATED_TOPICS:
            topic = Topic(**item)
            db.add(topic)
        db.commit()
        logger.info(f"Seeded {len(CURATED_TOPICS)} curated topics.")
        return len(CURATED_TOPICS)
    return 0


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
