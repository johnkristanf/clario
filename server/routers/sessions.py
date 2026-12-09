import uuid
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import select, desc

from db.session import get_db
from models.user import User
from models.topic import Topic
from models.session import PracticeSession
from models.evaluation import SpeechEvaluation
from schemas.session import (
    DailyMetricPoint,
    DailyPracticePoint,
    PracticeSessionResponse,
    UserHistoryResponse,
    UserMetricsResponse,
    UserProgressionDimension,
)
from services.exercise_config import EXERCISE_RUBRICS, VALID_EXERCISE_TYPES
from services.storage import storage_service
from services.pipeline import pipeline_service

router = APIRouter(prefix="/sessions", tags=["sessions"])


def _resolve_session_exercise_type(sess: PracticeSession) -> str:
    if sess.evaluation and getattr(sess.evaluation, "exercise_type", None):
        return sess.evaluation.exercise_type
    if sess.topic and getattr(sess.topic, "exercise_type", None):
        return sess.topic.exercise_type
    return "timed_speaking"


def _normalize_filter_exercise_type(exercise_type: str | None) -> str | None:
    if not exercise_type:
        return None
    val = exercise_type.strip().lower()
    if val in ("all", ""):
        return None
    return val if val in VALID_EXERCISE_TYPES else None


@router.post("/upload")
async def upload_speech_session(
    background_tasks: BackgroundTasks,
    audio: UploadFile = File(...),
    user_id: str = Form(...),
    topic_id: int | None = Form(None),
    db: Session = Depends(get_db),
):
    # Ensure user exists or create guest record
    user = db.get(User, user_id)
    if not user:
        user = User(id=user_id, full_name="Clario Speaker")
        db.add(user)
        db.commit()

    # Read uploaded audio content
    content = await audio.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Empty audio file uploaded")

    # Save audio file
    filename = audio.filename or "recording.m4a"
    audio_url, local_path = await storage_service.save_audio_file(content, filename)

    session_id = str(uuid.uuid4())
    practice_session = PracticeSession(
        id=session_id,
        user_id=user_id,
        topic_id=topic_id,
        audio_url=audio_url,
        duration_seconds=0.0,
        status="processing",
    )
    db.add(practice_session)
    db.commit()

    # Trigger background evaluation pipeline
    background_tasks.add_task(
        pipeline_service.run_evaluation_pipeline,
        session_id=session_id,
        local_audio_path=local_path,
        topic_id=topic_id,
    )

    return {
        "session_id": session_id,
        "status": "processing",
        "audio_url": audio_url,
        "message": "Audio uploaded successfully. Processing evaluation.",
    }


@router.get("/{session_id}", response_model=PracticeSessionResponse)
def get_session_details(session_id: str, db: Session = Depends(get_db)):
    session = db.get(PracticeSession, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Practice session not found")
    return session


@router.get("/user/{user_id}/history", response_model=UserHistoryResponse)
def get_user_history(
    user_id: str,
    exercise_type: str | None = Query(None, description="Optional exercise_type filter"),
    db: Session = Depends(get_db),
):
    all_sessions = db.scalars(
        select(PracticeSession)
        .options(joinedload(PracticeSession.topic), joinedload(PracticeSession.evaluation))
        .where(PracticeSession.user_id == user_id)
        .order_by(desc(PracticeSession.created_at))
    ).all()

    ex_filter = _normalize_filter_exercise_type(exercise_type)
    sessions = (
        [s for s in all_sessions if _resolve_session_exercise_type(s) == ex_filter]
        if ex_filter
        else all_sessions
    )

    total_sessions = len(sessions)
    if total_sessions == 0:
        # Preserve overall streak even when filtered view has no sessions yet
        streak = 0
        if all_sessions:
            all_dates = sorted({s.created_at.date() for s in all_sessions}, reverse=True)
            today = datetime.now(timezone.utc).date()
            check_date = today
            for d in all_dates:
                if d == check_date or d == check_date - timedelta(days=1):
                    streak += 1
                    check_date = d
                else:
                    break
            streak = max(streak, 1)

        return UserHistoryResponse(
            user_id=user_id,
            total_sessions=0,
            streak_days=streak,
            dimension_progression=[],
            persistent_weaknesses=["Complete your first speaking session to uncover your communication patterns."],
            recent_sessions=[],
        )

    # 1. Calculate streak (consecutive days across all practice)
    session_dates = sorted({s.created_at.date() for s in all_sessions}, reverse=True)
    today = datetime.now(timezone.utc).date()
    streak = 0
    check_date = today

    for d in session_dates:
        if d == check_date or d == check_date - timedelta(days=1):
            streak += 1
            check_date = d
        else:
            break

    # 2. Extract evaluations to compute progression across active dimensions
    evaluations = [s.evaluation for s in reversed(sessions) if s.evaluation is not None]

    dimension_progression = []
    persistent_weaknesses = []

    if evaluations:
        first_quarter = evaluations[: max(len(evaluations) // 3, 1)]
        recent_quarter = evaluations[-max(len(evaluations) // 3, 1):]

        if ex_filter and ex_filter != "timed_speaking":
            rubric = EXERCISE_RUBRICS[ex_filter]

            def _score_for_key(ev: SpeechEvaluation, dim_key: str) -> float:
                for item in (ev.dimension_scores or []):
                    if isinstance(item, dict) and item.get("key") == dim_key:
                        return float(item.get("score", ev.overall_score))
                return float(ev.overall_score)

            for spec in rubric:
                key = spec["key"]
                init_avg = round(sum(_score_for_key(e, key) for e in first_quarter) / len(first_quarter), 1)
                curr_avg = round(sum(_score_for_key(e, key) for e in recent_quarter) / len(recent_quarter), 1)
                diff = round(curr_avg - init_avg, 1)
                dimension_progression.append(
                    UserProgressionDimension(
                        dimension=spec["label"],
                        initial_average=init_avg,
                        current_average=curr_avg,
                        change=diff,
                    )
                )
        else:
            dimensions = ["Clarity", "Structure", "Fluency", "Vocabulary", "Grammar", "Relevance", "Confidence"]
            dim_field_map = {
                "Clarity": "clarity_score",
                "Structure": "structure_score",
                "Fluency": "fluency_score",
                "Vocabulary": "vocabulary_score",
                "Grammar": "grammar_score",
                "Relevance": "relevance_score",
                "Confidence": "confidence_score",
            }
            for dim in dimensions:
                field = dim_field_map[dim]
                init_avg = round(sum(getattr(e, field) for e in first_quarter) / len(first_quarter), 1)
                curr_avg = round(sum(getattr(e, field) for e in recent_quarter) / len(recent_quarter), 1)
                diff = round(curr_avg - init_avg, 1)

                dimension_progression.append(
                    UserProgressionDimension(
                        dimension=dim,
                        initial_average=init_avg,
                        current_average=curr_avg,
                        change=diff,
                    )
                )

        # Identify persistent weaknesses
        lowest_dim = min(dimension_progression, key=lambda d: d.current_average)
        if lowest_dim.current_average < 75:
            persistent_weaknesses.append(f"Struggles with {lowest_dim.dimension.lower()} (Current avg: {lowest_dim.current_average}%).")

        # Check filler words count across sessions
        avg_fillers = sum(e.filler_words_count for e in evaluations) / len(evaluations)
        if avg_fillers > 4:
            persistent_weaknesses.append(f"Frequent filler words (averaging {round(avg_fillers, 1)} per session).")

        # Check long pauses
        avg_pauses = sum(e.long_pauses_duration for e in evaluations) / len(evaluations)
        if avg_pauses > 3.0:
            persistent_weaknesses.append(f"Hesitations and long pauses (averaging {round(avg_pauses, 1)}s of pause per session).")

        if not persistent_weaknesses:
            persistent_weaknesses.append("Strong balanced delivery across all communication dimensions.")

    return UserHistoryResponse(
        user_id=user_id,
        total_sessions=total_sessions,
        streak_days=max(streak, 1) if all_sessions else 0,
        dimension_progression=dimension_progression,
        persistent_weaknesses=persistent_weaknesses,
        recent_sessions=sessions[:15],
    )


@router.get("/user/{user_id}/metrics", response_model=UserMetricsResponse)
def get_user_metrics(
    user_id: str,
    days: int | None = Query(default=None, ge=1, le=3650),
    exercise_type: str | None = Query(default=None, description="Optional exercise_type filter"),
    db: Session = Depends(get_db),
):
    today = datetime.now(timezone.utc).date()
    stmt = (
        select(PracticeSession)
        .options(joinedload(PracticeSession.evaluation), joinedload(PracticeSession.topic))
        .where(PracticeSession.user_id == user_id)
        .order_by(PracticeSession.created_at)
    )
    if days is not None:
        start_date = today - timedelta(days=days - 1)
        start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)
        stmt = stmt.where(PracticeSession.created_at >= start_dt)

    sessions = db.scalars(stmt).all()
    ex_filter = _normalize_filter_exercise_type(exercise_type)
    if ex_filter:
        sessions = [s for s in sessions if _resolve_session_exercise_type(s) == ex_filter]

    minutes_by_day: dict = defaultdict(float)
    evals_by_day: dict = defaultdict(list)

    for s in sessions:
        dt = s.created_at if s.created_at.tzinfo else s.created_at.replace(tzinfo=timezone.utc)
        day = dt.astimezone(timezone.utc).date()
        minutes_by_day[day] += max(s.duration_seconds or 0.0, 0.0) / 60.0
        if s.evaluation is not None:
            evals_by_day[day].append(s.evaluation)

    if days is not None:
        cal_start = today - timedelta(days=days - 1)
    elif minutes_by_day:
        earliest = min(minutes_by_day.keys())
        cal_start = min(earliest, today - timedelta(days=6))
    else:
        cal_start = None

    practice_minutes: list[DailyPracticePoint] = []
    if cal_start is not None:
        span = (today - cal_start).days + 1
        for offset in range(span):
            d = cal_start + timedelta(days=offset)
            practice_minutes.append(
                DailyPracticePoint(
                    date=d.isoformat(),
                    minutes=round(minutes_by_day.get(d, 0.0), 2),
                )
            )

    trends: list[DailyMetricPoint] = []
    for d in sorted(evals_by_day.keys()):
        evs = evals_by_day[d]
        count = len(evs)
        trends.append(
            DailyMetricPoint(
                date=d.isoformat(),
                words_per_minute=round(sum(e.speaking_rate_wpm for e in evs) / count, 1),
                overall_score=round(sum(e.overall_score for e in evs) / count, 1),
                clarity_score=round(sum(e.clarity_score for e in evs) / count, 1),
                filler_words=round(sum(e.filler_words_count for e in evs) / count, 1),
                session_count=count,
            )
        )

    return UserMetricsResponse(
        user_id=user_id,
        days=days,
        practice_minutes=practice_minutes,
        trends=trends,
    )
