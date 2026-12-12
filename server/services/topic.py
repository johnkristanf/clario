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
from services.exercise_config import (
    EXERCISE_CATEGORIES,
    EXERCISE_FIELDS,
    EXERCISE_META,
    EXERCISE_RUBRICS,
    normalize_exercise_type,
)

TOPIC_CATEGORIES = EXERCISE_CATEGORIES["timed_speaking"]

VALID_DIFFICULTIES = {"Beginner", "Intermediate", "Advanced"}

TOPIC_FRAMEWORKS = {
    "prep": "PREP Framework (Point, Reason, Example, Point)",
    "bluf": "BLUF (Bottom Line Up Front)",
    "scqa": "SCQA (Situation, Complication, Question, Answer)",
    "pyramid principle": "Pyramid Principle (Core Recommendation, 3 Pillars, Evidence)",
    "star": "STAR Method (Situation, Task, Action, Result)",
}

EXERCISE_FALLBACK_TOPICS: dict[str, list[dict]] = {
    "speech_enhancer": [
        {
            "category": "Non-technical friend",
            "field": "Technology",
            "title": "How DNS Works",
            "prompt": "Explain how typing a website name takes you to the right server without using technical jargon.",
            "suggested_framework": EXERCISE_META["speech_enhancer"]["default_framework"],
        },
        {
            "category": "10-year-old",
            "field": "Science & Health",
            "title": "Why Vaccines Train Immunity",
            "prompt": "Explain how a vaccine teaches the body to recognize a germ using a playful everyday comparison.",
            "suggested_framework": EXERCISE_META["speech_enhancer"]["default_framework"],
        },
        {
            "category": "Busy executive",
            "field": "Business & Work",
            "title": "Latency vs Throughput",
            "prompt": "Explain the difference between speed of one request and total capacity, in plain business terms.",
            "suggested_framework": EXERCISE_META["speech_enhancer"]["default_framework"],
        },
    ],
    "introduction_builder": [
        {
            "category": "Job Interview",
            "title": "Role-Fit 60s Intro",
            "prompt": "Introduce yourself to an interviewer by connecting your past focus, strengths, and why this role fits now.",
            "suggested_framework": EXERCISE_META["introduction_builder"]["default_framework"],
        },
        {
            "category": "Networking Event",
            "title": "Memorable Event Intro",
            "prompt": "Introduce yourself to someone you just met at a conference with a clear hook and natural follow-up.",
            "suggested_framework": EXERCISE_META["introduction_builder"]["default_framework"],
        },
        {
            "category": "Team Kickoff",
            "title": "Project Kickoff Hello",
            "prompt": "Introduce yourself to a new cross-functional team so they know how you work and how you can help.",
            "suggested_framework": EXERCISE_META["introduction_builder"]["default_framework"],
        },
    ],
    "story_builder": [
        {
            "category": "Everyday Mishap",
            "title": "Locked Out in the Rain",
            "prompt": "Turn an ordinary small inconvenience into an engaging story with tension, reaction, and a takeaway.",
            "suggested_framework": EXERCISE_META["story_builder"]["default_framework"],
        },
        {
            "category": "Unexpected Lesson",
            "title": "The Overheard Conversation",
            "prompt": "Share a brief ordinary moment that unexpectedly changed how you see a daily habit or relationship.",
            "suggested_framework": EXERCISE_META["story_builder"]["default_framework"],
        },
        {
            "category": "Small Win",
            "title": "Fixing Something Broken",
            "prompt": "Tell the story of a modest everyday problem you stuck with until it worked, and what changed after.",
            "suggested_framework": EXERCISE_META["story_builder"]["default_framework"],
        },
    ],
}

FALLBACK_AI_TOPICS = [
    {
        "category": "Self-expression",
        "field": "Everyday Life",
        "title": "Unlearning a Habit",
        "prompt": "Describe a mindset or habit you had to deliberately unlearn and what replaced it.",
        "suggested_framework": TOPIC_FRAMEWORKS["prep"],
    },
    {
        "category": "Critical thinking",
        "field": "Technology",
        "title": "Convenience vs Craft",
        "prompt": "Lead with your clear stance on when optimizing for speed in digital products quietly erodes craft.",
        "suggested_framework": TOPIC_FRAMEWORKS["bluf"],
    },
    {
        "category": "Problem-solving",
        "field": "Business & Work",
        "title": "Reducing Meeting Fatigue",
        "prompt": "Frame the problem of meeting overload on a remote team and propose a policy to cut meeting time in half.",
        "suggested_framework": TOPIC_FRAMEWORKS["scqa"],
    },
    {
        "category": "Storytelling",
        "field": "Education",
        "title": "The Unexpected Mentor",
        "prompt": "Share a moment when advice from an unexpected person changed how you approached a challenge.",
        "suggested_framework": TOPIC_FRAMEWORKS["star"],
    },
    {
        "category": "Professional communication",
        "field": "Business & Work",
        "title": "Delivering Tough Tradeoffs",
        "prompt": "Present your recommendation for delaying a major feature to a skeptical executive stakeholder.",
        "suggested_framework": TOPIC_FRAMEWORKS["pyramid principle"],
    },
    {
        "category": "Argumentation",
        "field": "Education",
        "title": "Depth vs Breadth",
        "prompt": "Argue whether early-career professionals benefit more from deep specialization or broad versatility.",
        "suggested_framework": TOPIC_FRAMEWORKS["prep"],
    },
    {
        "category": "General knowledge",
        "field": "Society & Culture",
        "title": "Cities Built for People",
        "prompt": "State your top recommendation to make modern cities healthier and back it with three concrete pillars.",
        "suggested_framework": TOPIC_FRAMEWORKS["pyramid principle"],
    },
    {
        "category": "Spontaneous thinking",
        "field": "Science & Health",
        "title": "One Skill for Everyone",
        "prompt": "Open with your single pick for the daily habit every adult should practice weekly, then defend it.",
        "suggested_framework": TOPIC_FRAMEWORKS["bluf"],
    },
]

class TopicService:
    @staticmethod
    def seed_initial_topics(db: Session):
        """Seeds curated topics if table is empty."""
        seed_topics(db)

    @staticmethod
    def _resolve_field(field: str | None) -> str | None:
        if not field or not field.strip():
            return None
        lookup = {f["name"].lower(): f["name"] for f in EXERCISE_FIELDS}
        return lookup.get(field.strip().lower())

    @staticmethod
    def get_daily_topic(
        user_id: str | None,
        db: Session,
        difficulty: str | None = None,
        exercise_type: str | None = None,
        category: str | None = None,
        field: str | None = None,
    ) -> Topic:
        """
        Gets a daily topic avoiding repetitive prompts from user's recent history.
        """
        TopicService.seed_initial_topics(db)
        ex_type = normalize_exercise_type(exercise_type)
        resolved_field = TopicService._resolve_field(field)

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

        def _pick(diff_val: str | None, cat_val: str | None, field_val: str | None) -> Topic | None:
            q = select(Topic).where(Topic.is_active == True, Topic.exercise_type == ex_type)
            if diff_val:
                q = q.where(Topic.difficulty == diff_val)
            if cat_val:
                q = q.where(Topic.category == cat_val)
            if field_val:
                q = q.where(Topic.field == field_val)
            if recent_topic_ids:
                fresh = db.scalars(q.where(not_(Topic.id.in_(recent_topic_ids)))).all()
                if fresh:
                    return random.choice(fresh)
            rows = db.scalars(q).all()
            return random.choice(rows) if rows else None

        # Exact match first, then graceful filter relaxation preserving field preference
        candidates = [
            (difficulty, category, resolved_field),
            (None, category, resolved_field),
            (difficulty, None, resolved_field),
            (None, None, resolved_field),
            (difficulty, category, None),
            (None, None, None),
        ]
        for d_val, c_val, f_val in candidates:
            picked = _pick(d_val, c_val, f_val)
            if picked:
                return picked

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
        preferred_field: str | None = None,
        preferred_difficulty: str | None = None,
        preferred_framework: str | None = None,
        exercise_type: str | None = None,
    ) -> Topic:
        """
        Generates a fresh AI topic saved with is_active=False so it overrides
        the user's active prompt without mixing into the seeded shuffle pool.
        """
        TopicService.seed_initial_topics(db)
        ex_type = normalize_exercise_type(exercise_type)
        meta = EXERCISE_META[ex_type]

        difficulty = preferred_difficulty if preferred_difficulty in VALID_DIFFICULTIES else "Intermediate"
        category_list = EXERCISE_CATEGORIES[ex_type]
        category_names = [c["name"] for c in category_list]
        category_lookup = {name.lower(): name for name in category_names}
        resolved_category = (
            category_lookup.get(preferred_category.strip().lower())
            if preferred_category and preferred_category.strip()
            else None
        )
        field_names = [f["name"] for f in EXERCISE_FIELDS]
        field_lookup = {name.lower(): name for name in field_names}
        resolved_field = TopicService._resolve_field(preferred_field)
        resolved_framework = TopicService._resolve_framework(preferred_framework)
        allowed_frameworks = (
            list(TOPIC_FRAMEWORKS.values())
            if ex_type == "timed_speaking"
            else [meta["default_framework"]]
        )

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
            .where(Topic.is_active == False, Topic.exercise_type == ex_type)
            .order_by(Topic.id.desc())
            .limit(5)
        ).all()
        recent_titles = list(dict.fromkeys([*recent_practiced, *recent_ai]))

        generated: dict | None = None
        if settings.OPENAI_API_KEY:
            try:
                generated = await TopicService._call_openai_topic(
                    exercise_type=ex_type,
                    difficulty=difficulty,
                    preferred_category=resolved_category,
                    allowed_categories=category_names,
                    preferred_field=resolved_field,
                    allowed_fields=field_names,
                    preferred_framework=resolved_framework,
                    allowed_frameworks=allowed_frameworks,
                    recent_titles=recent_titles,
                )
            except Exception as e:
                print(f"[TopicService] OpenAI API error: {e}. Falling back to local topic generator.")

        if not generated:
            generated = TopicService._fallback_ai_topic(
                exercise_type=ex_type,
                category=resolved_category,
                field=resolved_field,
                framework=resolved_framework,
                recent_titles=recent_titles,
            )

        final_category = category_lookup.get(
            str(generated.get("category", "")).strip().lower(),
            resolved_category or random.choice(category_names),
        )
        final_field = field_lookup.get(
            str(generated.get("field", "")).strip().lower(),
            resolved_field,
        )
        title = str(generated.get("title") or "Fresh Perspective").strip()[:255]
        prompt = str(generated.get("prompt") or meta["objective"]).strip()
        framework = (
            resolved_framework
            or str(generated.get("suggested_framework") or meta["default_framework"]).strip()[:128]
        )

        topic = Topic(
            exercise_type=ex_type,
            category=final_category[:64],
            field=final_field[:64] if final_field else None,
            title=title,
            prompt=prompt,
            difficulty=difficulty,
            prep_time_seconds=meta["prep_time_seconds"],
            speaking_time_seconds=meta["speaking_time_seconds"],
            suggested_framework=framework,
            is_active=False,
        )
        db.add(topic)
        db.commit()
        db.refresh(topic)
        return topic

    @staticmethod
    async def _call_openai_topic(
        exercise_type: str,
        difficulty: str,
        preferred_category: str | None,
        allowed_categories: list[str],
        preferred_field: str | None,
        allowed_fields: list[str],
        preferred_framework: str | None,
        allowed_frameworks: list[str],
        recent_titles: list[str],
    ) -> dict | None:
        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        system_prompt = get_prompt("topic_generation_system.md")
        user_template = get_prompt("topic_generation_user.md")
        meta = EXERCISE_META[exercise_type]

        user_content = (
            user_template
            .replace("{difficulty}", difficulty)
            .replace("{preferred_category}", preferred_category or "Any (choose the best fit)")
            .replace("{allowed_categories}", ", ".join(allowed_categories))
            .replace("{preferred_field}", preferred_field or "Any (choose the best fit)")
            .replace("{allowed_fields}", ", ".join(allowed_fields))
            .replace("{preferred_framework}", preferred_framework or "Any (choose the best fit)")
            .replace("{allowed_frameworks}", ", ".join(allowed_frameworks))
            .replace("{recent_topics}", ", ".join(recent_titles) if recent_titles else "None")
        )
        if exercise_type != "timed_speaking":
            user_content = (
                f"Exercise Mode: {meta['name']} ({exercise_type})\n"
                f"Exercise Objective: {meta['objective']}\n"
                f"Prep/Speak Timing: {meta['prep_time_seconds']}s prep, {meta['speaking_time_seconds']}s speak\n"
                + user_content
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
        exercise_type: str,
        category: str | None,
        field: str | None,
        framework: str | None,
        recent_titles: list[str],
    ) -> dict:
        candidates = EXERCISE_FALLBACK_TOPICS.get(exercise_type, FALLBACK_AI_TOPICS)
        if category:
            cat_matches = [t for t in candidates if t["category"] == category]
            if cat_matches:
                candidates = cat_matches
        if field:
            field_matches = [t for t in candidates if t.get("field") == field]
            if field_matches:
                candidates = field_matches
        if framework:
            fw_matches = [t for t in candidates if t["suggested_framework"] == framework]
            if fw_matches:
                candidates = fw_matches

        fresh = [t for t in candidates if t["title"] not in recent_titles]
        picked = dict(random.choice(fresh or candidates))
        if field:
            picked["field"] = field
        if framework:
            picked["suggested_framework"] = framework
        return picked


topic_service = TopicService()
