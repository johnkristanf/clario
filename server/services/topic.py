import json
import random
import re
from openai import AsyncOpenAI
from sqlalchemy.orm import Session
from sqlalchemy import select, not_
from core.config import settings
from db.seed import CURATED_TOPICS, seed_topics
from models.topic import Topic
from models.session import PracticeSession
from models.evaluation import SpeechEvaluation
from services.evaluation import get_prompt

TOPIC_CATEGORIES = [
    {"name": "Self-expression", "description": "Articulate personal growth, values, and core philosophies."},
    {"name": "Critical thinking", "description": "Analyze arguments, identify nuances, and think deeply."},
    {"name": "Problem-solving", "description": "Structure solutions, evaluate trade-offs, and address complexity."},
    {"name": "Storytelling", "description": "Engage listeners through narrative arcs and pivotal lessons."},
    {"name": "Professional communication", "description": "Explain technical topics clearly and persuade stakeholders."},
    {"name": "Argumentation", "description": "Defend positions with evidence and structured counter-arguments."},
    {"name": "General knowledge", "description": "Synthesize societal principles, history, and broad concepts."},
    {"name": "Spontaneous thinking", "description": "Think fast on your feet when confronted with novel prompts."},
]

VALID_DIFFICULTIES = {"Beginner", "Intermediate", "Advanced"}

TOPIC_FRAMEWORKS = {
    "prep": "PREP Framework (Point, Reason, Example, Point)",
    "bluf": "BLUF (Bottom Line Up Front)",
    "scqa": "SCQA (Situation, Complication, Question, Answer)",
    "pyramid principle": "Pyramid Principle (Core Recommendation, 3 Pillars, Evidence)",
    "star": "STAR Method (Situation, Task, Action, Result)",
}

FALLBACK_AI_TOPICS = [
    {
        "category": "Self-expression",
        "title": "Unlearning a Habit",
        "prompt": "Describe a mindset or habit you had to deliberately unlearn and what replaced it.",
        "suggested_framework": TOPIC_FRAMEWORKS["prep"],
    },
    {
        "category": "Critical thinking",
        "title": "Convenience vs Craft",
        "prompt": "Lead with your clear stance on when optimizing for speed quietly erodes work quality.",
        "suggested_framework": TOPIC_FRAMEWORKS["bluf"],
    },
    {
        "category": "Problem-solving",
        "title": "Reducing Meeting Fatigue",
        "prompt": "Frame the problem of meeting overload on a remote team and propose a policy to cut meeting time in half.",
        "suggested_framework": TOPIC_FRAMEWORKS["scqa"],
    },
    {
        "category": "Storytelling",
        "title": "The Unexpected Mentor",
        "prompt": "Share a moment when advice from an unexpected person changed how you approached a challenge.",
        "suggested_framework": TOPIC_FRAMEWORKS["star"],
    },
    {
        "category": "Professional communication",
        "title": "Delivering Tough Tradeoffs",
        "prompt": "Present your recommendation for delaying a major feature to a skeptical executive stakeholder.",
        "suggested_framework": TOPIC_FRAMEWORKS["pyramid principle"],
    },
    {
        "category": "Argumentation",
        "title": "Depth vs Breadth",
        "prompt": "Argue whether early-career professionals benefit more from deep specialization or broad versatility.",
        "suggested_framework": TOPIC_FRAMEWORKS["prep"],
    },
    {
        "category": "General knowledge",
        "title": "Cities Built for People",
        "prompt": "State your top recommendation to make modern cities healthier and back it with three concrete pillars.",
        "suggested_framework": TOPIC_FRAMEWORKS["pyramid principle"],
    },
    {
        "category": "Spontaneous thinking",
        "title": "One Skill for Everyone",
        "prompt": "Open with your single pick for the communication skill every adult should practice weekly, then defend it.",
        "suggested_framework": TOPIC_FRAMEWORKS["bluf"],
    },
]

class TopicService:
    @staticmethod
    def seed_initial_topics(db: Session):
        """Seeds curated topics if table is empty."""
        seed_topics(db)

    @staticmethod
    def get_daily_topic(user_id: str | None, db: Session, difficulty: str | None = None) -> Topic:
        """
        Gets a daily topic avoiding repetitive prompts from user's recent history.
        """
        TopicService.seed_initial_topics(db)

        # Find recent topic IDs practiced by user in past 10 sessions
        recent_topic_ids = []
        if user_id:
            recent_sessions = db.scalars(
                select(PracticeSession.topic_id)
                .where(PracticeSession.user_id == user_id, PracticeSession.topic_id.is_not(None))
                .order_by(PracticeSession.created_at.desc())
                .limit(10)
            ).all()
            recent_topic_ids = [tid for tid in recent_sessions if tid]

        query = select(Topic).where(Topic.is_active == True)
        if difficulty:
            query = query.where(Topic.difficulty == difficulty)

        # Exclude recent topic IDs if candidates remain
        if recent_topic_ids:
            fresh_query = query.where(not_(Topic.id.in_(recent_topic_ids)))
            fresh_topics = db.scalars(fresh_query).all()
            if fresh_topics:
                return random.choice(fresh_topics)

        # Fallback to any active topic
        all_topics = db.scalars(query).all()
        if all_topics:
            return random.choice(all_topics)

        # Create one if somehow none exists
        default = Topic(**CURATED_TOPICS[0])
        db.add(default)
        db.commit()
        db.refresh(default)
        return default

    @staticmethod
    def get_weakness_based_topic(user_id: str, db: Session) -> Topic:
        """
        Finds user's weakest articulation dimension and picks a tailored topic.
        """
        TopicService.seed_initial_topics(db)

        # Query user's past evaluations
        evaluations = db.scalars(
            select(SpeechEvaluation)
            .join(PracticeSession, SpeechEvaluation.session_id == PracticeSession.id)
            .where(PracticeSession.user_id == user_id)
            .order_by(SpeechEvaluation.created_at.desc())
            .limit(10)
        ).all()

        target_category = "Critical thinking"
        if evaluations:
            # Average scores across dimensions
            dim_sums = {
                "clarity": sum(e.clarity_score for e in evaluations) / len(evaluations),
                "structure": sum(e.structure_score for e in evaluations) / len(evaluations),
                "fluency": sum(e.fluency_score for e in evaluations) / len(evaluations),
                "vocabulary": sum(e.vocabulary_score for e in evaluations) / len(evaluations),
                "grammar": sum(e.grammar_score for e in evaluations) / len(evaluations),
                "relevance": sum(e.relevance_score for e in evaluations) / len(evaluations),
                "confidence": sum(e.confidence_score for e in evaluations) / len(evaluations),
            }
            weakest_dim = min(dim_sums, key=dim_sums.get)

            # Map weakness to category
            category_mapping = {
                "structure": "Argumentation",
                "fluency": "Spontaneous thinking",
                "clarity": "Professional communication",
                "vocabulary": "Critical thinking",
                "grammar": "Self-expression",
                "relevance": "Problem-solving",
                "confidence": "Storytelling",
            }
            target_category = category_mapping.get(weakest_dim, "Argumentation")

        # Select topic from that category
        topics = db.scalars(select(Topic).where(Topic.category == target_category, Topic.is_active == True)).all()
        if topics:
            return random.choice(topics)

        return TopicService.get_daily_topic(user_id, db)

    @staticmethod
    def _resolve_framework(preferred_framework: str | None) -> str | None:
        if not preferred_framework or not preferred_framework.strip():
            return None
        needle = preferred_framework.strip().lower()
        if needle in TOPIC_FRAMEWORKS:
            return TOPIC_FRAMEWORKS[needle]
        for key, label in TOPIC_FRAMEWORKS.items():
            if needle == label.lower() or needle.startswith(key):
                return label
        return None

    @staticmethod
    async def generate_ai_topic(
        user_id: str,
        db: Session,
        preferred_category: str | None = None,
        preferred_difficulty: str | None = None,
        preferred_framework: str | None = None,
    ) -> Topic:
        """
        Generates a fresh AI topic saved with is_active=False so it overrides
        the user's active prompt without mixing into the seeded shuffle pool.
        """
        TopicService.seed_initial_topics(db)

        difficulty = preferred_difficulty if preferred_difficulty in VALID_DIFFICULTIES else "Intermediate"
        category_names = [c["name"] for c in TOPIC_CATEGORIES]
        category_lookup = {name.lower(): name for name in category_names}
        resolved_category = (
            category_lookup.get(preferred_category.strip().lower())
            if preferred_category and preferred_category.strip()
            else None
        )
        resolved_framework = TopicService._resolve_framework(preferred_framework)
        allowed_frameworks = list(TOPIC_FRAMEWORKS.values())

        # Avoid recent practiced topics and recent AI-generated topics
        recent_practiced = db.scalars(
            select(Topic.title)
            .join(PracticeSession, PracticeSession.topic_id == Topic.id)
            .where(PracticeSession.user_id == user_id)
            .order_by(PracticeSession.created_at.desc())
            .limit(10)
        ).all()
        recent_ai = db.scalars(
            select(Topic.title)
            .where(Topic.is_active == False)
            .order_by(Topic.id.desc())
            .limit(5)
        ).all()
        recent_titles = list(dict.fromkeys([*recent_practiced, *recent_ai]))

        generated: dict | None = None
        if settings.OPENAI_API_KEY:
            try:
                generated = await TopicService._call_openai_topic(
                    difficulty=difficulty,
                    preferred_category=resolved_category,
                    allowed_categories=category_names,
                    preferred_framework=resolved_framework,
                    allowed_frameworks=allowed_frameworks,
                    recent_titles=recent_titles,
                )
            except Exception as e:
                print(f"[TopicService] OpenAI API error: {e}. Falling back to local topic generator.")

        if not generated:
            generated = TopicService._fallback_ai_topic(
                category=resolved_category,
                framework=resolved_framework,
                recent_titles=recent_titles,
            )

        final_category = category_lookup.get(
            str(generated.get("category", "")).strip().lower(),
            resolved_category or random.choice(category_names),
        )
        title = str(generated.get("title") or "Fresh Perspective").strip()[:255]
        prompt = str(generated.get("prompt") or "Share a clear, structured perspective on an idea that matters to you.").strip()
        framework = resolved_framework or str(generated.get("suggested_framework") or TOPIC_FRAMEWORKS["prep"]).strip()[:128]

        topic = Topic(
            category=final_category[:64],
            title=title,
            prompt=prompt,
            difficulty=difficulty,
            prep_time_seconds=30,
            speaking_time_seconds=120,
            suggested_framework=framework,
            is_active=False,
        )
        db.add(topic)
        db.commit()
        db.refresh(topic)
        return topic

    @staticmethod
    async def _call_openai_topic(
        difficulty: str,
        preferred_category: str | None,
        allowed_categories: list[str],
        preferred_framework: str | None,
        allowed_frameworks: list[str],
        recent_titles: list[str],
    ) -> dict | None:
        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        system_prompt = get_prompt("topic_generation_system.md")
        user_template = get_prompt("topic_generation_user.md")

        user_content = (
            user_template
            .replace("{difficulty}", difficulty)
            .replace("{preferred_category}", preferred_category or "Any (choose the best fit)")
            .replace("{allowed_categories}", ", ".join(allowed_categories))
            .replace("{preferred_framework}", preferred_framework or "Any (choose the best fit)")
            .replace("{allowed_frameworks}", ", ".join(allowed_frameworks))
            .replace("{recent_topics}", ", ".join(recent_titles) if recent_titles else "None")
        )

        response = await client.responses.create(
            model=settings.OPENAI_MODEL or "gpt-6-luna",
            instructions=system_prompt,
            input=user_content,
            text={"format": {"type": "json_object"}},
        )

        content = response.output_text.strip()
        if not content:
            return None
        if content.startswith("```"):
            content = re.sub(r"^```(?:json)?\s*", "", content)
            content = re.sub(r"\s*```$", "", content)
        return json.loads(content)

    @staticmethod
    def _fallback_ai_topic(
        category: str | None,
        framework: str | None,
        recent_titles: list[str],
    ) -> dict:
        candidates = FALLBACK_AI_TOPICS
        if category:
            cat_matches = [t for t in candidates if t["category"] == category]
            if cat_matches:
                candidates = cat_matches
        if framework:
            fw_matches = [t for t in candidates if t["suggested_framework"] == framework]
            if fw_matches:
                candidates = fw_matches

        fresh = [t for t in candidates if t["title"] not in recent_titles]
        picked = dict(random.choice(fresh or candidates))
        if framework:
            picked["suggested_framework"] = framework
        return picked


topic_service = TopicService()
