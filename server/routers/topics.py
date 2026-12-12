from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select

from db.session import get_db
from models.topic import Topic
from schemas.topic import GeneratePersonalizedTopicRequest, TopicResponse
from services.exercise_config import EXERCISE_CATEGORIES, EXERCISE_FIELDS, normalize_exercise_type
from services.topic import topic_service

router = APIRouter(prefix="/topics", tags=["topics"])


@router.get("/daily", response_model=TopicResponse)
def get_daily_topic(
    user_id: str | None = Query(None, description="Optional user ID to avoid recent topics"),
    difficulty: str | None = Query(None, description="Beginner | Intermediate | Advanced"),
    exercise_type: str | None = Query(None, description="timed_speaking | speech_enhancer | introduction_builder | story_builder"),
    category: str | None = Query(None, description="Optional category or context filter"),
    field: str | None = Query(None, description="Optional subject field filter (e.g., Technology)"),
    db: Session = Depends(get_db),
):
    topic = topic_service.get_daily_topic(
        user_id=user_id,
        db=db,
        difficulty=difficulty,
        exercise_type=exercise_type,
        category=category,
        field=field,
    )
    return topic


@router.get("/weakness-focused", response_model=TopicResponse)
def get_weakness_focused_topic(
    user_id: str = Query(..., description="User ID to evaluate weaknesses"),
    db: Session = Depends(get_db),
):
    topic = topic_service.get_weakness_based_topic(user_id=user_id, db=db)
    return topic


@router.post("/generate", response_model=TopicResponse)
async def generate_ai_topic(
    req: GeneratePersonalizedTopicRequest,
    db: Session = Depends(get_db),
):
    return await topic_service.generate_ai_topic(
        user_id=req.user_id,
        db=db,
        preferred_category=req.preferred_category,
        preferred_field=req.preferred_field,
        preferred_difficulty=req.preferred_difficulty,
        preferred_framework=req.preferred_framework,
        exercise_type=req.exercise_type,
    )


@router.get("/fields")
def list_fields():
    return EXERCISE_FIELDS


@router.get("/categories")
def list_categories(
    exercise_type: str | None = Query(None, description="Exercise type to fetch categories/contexts for"),
    db: Session = Depends(get_db),
):
    topic_service.seed_initial_topics(db)
    ex_type = normalize_exercise_type(exercise_type)
    return EXERCISE_CATEGORIES[ex_type]


@router.get("/{topic_id}", response_model=TopicResponse)
def get_topic_by_id(topic_id: int, db: Session = Depends(get_db)):
    topic = db.get(Topic, topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    return topic
