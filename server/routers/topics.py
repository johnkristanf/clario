from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select

from db.session import get_db
from models.topic import Topic
from schemas.topic import GeneratePersonalizedTopicRequest, TopicResponse
from services.topic import TOPIC_CATEGORIES, topic_service

router = APIRouter(prefix="/topics", tags=["topics"])


@router.get("/daily", response_model=TopicResponse)
def get_daily_topic(
    user_id: str | None = Query(None, description="Optional user ID to avoid recent topics"),
    difficulty: str | None = Query(None, description="Beginner | Intermediate | Advanced"),
    db: Session = Depends(get_db),
):
    topic = topic_service.get_daily_topic(user_id=user_id, db=db, difficulty=difficulty)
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
        preferred_difficulty=req.preferred_difficulty,
        preferred_framework=req.preferred_framework,
    )


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    topic_service.seed_initial_topics(db)
    return TOPIC_CATEGORIES


@router.get("/{topic_id}", response_model=TopicResponse)
def get_topic_by_id(topic_id: int, db: Session = Depends(get_db)):
    topic = db.get(Topic, topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    return topic
