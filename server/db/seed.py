"""Database seeding data and utilities."""

import logging
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models.topic import Topic

logger = logging.getLogger("db.seed")

CURATED_TOPICS = [
    # Self-expression
    {
        "category": "Self-expression",
        "title": "Recent Learning",
        "prompt": "Describe something you have learned recently and how it changed your perspective.",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "PREP Framework (Point, Reason, Example, Point)",
    },
    {
        "category": "Self-expression",
        "title": "Defining Moment",
        "prompt": "Reflect on a book, movie, or conversation that reshaped one of your core beliefs.",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "STAR Method (Situation, Task, Action, Result)",
    },
    {
        "category": "Self-expression",
        "title": "Personal Creed",
        "prompt": "If you had to distill your personal philosophy on work and life into three rules, what are they?",
        "difficulty": "Advanced",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Rule of Three (Introduction, 3 Pillars, Synthesis)",
    },
    # Critical thinking
    {
        "category": "Critical thinking",
        "title": "AI and Creativity",
        "prompt": "Is artificial intelligence making people less creative or expanding human capability?",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Dialectical Method (Thesis, Antithesis, Synthesis)",
    },
    {
        "category": "Critical thinking",
        "title": "Information Overload",
        "prompt": "Are modern notification streams degrading deep critical thinking across society?",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "PREP Framework (Point, Reason, Example, Point)",
    },
    {
        "category": "Critical thinking",
        "title": "Algorithmic Decision-Making",
        "prompt": "Should algorithms be permitted to make life-altering decisions in medicine or judicial bail?",
        "difficulty": "Advanced",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Toulmin Argument Model (Claim, Grounds, Warrant, Rebuttal)",
    },
    # Problem-solving
    {
        "category": "Problem-solving",
        "title": "Public Transportation",
        "prompt": "How would you improve public transportation and reduce congestion in your city?",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Problem-Solution-Impact Framework",
    },
    {
        "category": "Problem-solving",
        "title": "Affordable Housing",
        "prompt": "Propose a sustainable strategy to address urban housing affordability without stifling growth.",
        "difficulty": "Advanced",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Stakeholder Tradeoff Analysis",
    },
    # Storytelling
    {
        "category": "Storytelling",
        "title": "A Difficult Decision",
        "prompt": "Tell me about a difficult decision you had to make and what you learned from the outcome.",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "STAR Method (Situation, Task, Action, Result)",
    },
    {
        "category": "Storytelling",
        "title": "The Overcoming Narrative",
        "prompt": "Recount an unexpected failure that later turned out to be a valuable turning point.",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Hero's Journey in Miniature (Conflict, Pivot, Resolution)",
    },
    # Professional communication
    {
        "category": "Professional communication",
        "title": "Demystifying Tech",
        "prompt": "Explain a complex technical concept (like cloud computing or APIs) to a non-technical person.",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Analogy Bridge (Familiar Concept -> Bridge -> New Concept)",
    },
    {
        "category": "Professional communication",
        "title": "Executive Pitch",
        "prompt": "Convince your company leadership to invest in modernizing internal communication tools.",
        "difficulty": "Advanced",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Minto Pyramid Principle (Core Recommendation -> 3 Reasons -> Evidence)",
    },
    # Argumentation
    {
        "category": "Argumentation",
        "title": "Skills vs Degrees",
        "prompt": "Should modern companies prioritize proven practical skills over formal academic degrees?",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "PREP Framework (Point, Reason, Example, Point)",
    },
    {
        "category": "Argumentation",
        "title": "Remote vs In-Office Work",
        "prompt": "Argue whether full remote flexibility or mandatory in-office presence yields greater long-term innovation.",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Comparative Advantage Framework",
    },
    # General knowledge
    {
        "category": "General knowledge",
        "title": "Qualities of Leadership",
        "prompt": "What truly makes a good leader during times of crisis and uncertainty?",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Rule of Three (Vision, Empathy, Decisiveness)",
    },
    {
        "category": "General knowledge",
        "title": "The Future of Education",
        "prompt": "What fundamental change will higher education undergo over the next two decades?",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Trend Extrapolation & Synthesis",
    },
    # Spontaneous thinking
    {
        "category": "Spontaneous thinking",
        "title": "Changing Society",
        "prompt": "If you could change one fundamental norm in modern society overnight, what would it be and why?",
        "difficulty": "Beginner",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "What If -> Why -> Ripple Effect",
    },
    {
        "category": "Spontaneous thinking",
        "title": "The Time Capsule",
        "prompt": "You are burying an artifact that represents the year 2026 for archaeologists in 3026. What is it?",
        "difficulty": "Intermediate",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "suggested_framework": "Symbolic Resonance -> Justification -> Legacy",
    },
]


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
