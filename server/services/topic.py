import random
from sqlalchemy.orm import Session
from sqlalchemy import select, func, not_
from core.config import settings
from db.seed import CURATED_TOPICS, seed_topics
from models.topic import Topic
from models.session import PracticeSession
from models.evaluation import SpeechEvaluation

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


topic_service = TopicService()
