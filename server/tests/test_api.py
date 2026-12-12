import io
import pytest
from fastapi.testclient import TestClient
from main import app


def test_root():
    with TestClient(app) as client:
        response = client.get("/")
        assert response.status_code == 200
        assert response.json()["status"] == "healthy"


def test_get_daily_topic():
    with TestClient(app) as client:
        response = client.get("/api/v1/topics/daily")
        assert response.status_code == 200
        data = response.json()
        assert "prompt" in data
        assert "category" in data
        assert "difficulty" in data


def test_get_categories():
    with TestClient(app) as client:
        response = client.get("/api/v1/topics/categories")
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 8


def test_upload_and_evaluate_flow():
    import numpy as np
    import soundfile as sf

    sr = 16000
    t = np.linspace(0, 2.0, int(sr * 2.0), endpoint=False)
    audio_data = 0.5 * np.sin(2 * np.pi * 440 * t)
    bio = io.BytesIO()
    sf.write(bio, audio_data, sr, format="WAV")
    bio.seek(0)

    with TestClient(app) as client:
        files = {"audio": ("test_speech.wav", bio, "audio/wav")}
        data = {"user_id": "test_user_1", "topic_id": "1"}
        response = client.post("/api/v1/sessions/upload", files=files, data=data)
        assert response.status_code == 200
        res_data = response.json()
        session_id = res_data["session_id"]
        assert res_data["status"] == "processing"

        # Poll status
        status_resp = client.get(f"/api/v1/evaluations/status/{session_id}")
        assert status_resp.status_code == 200
        status_data = status_resp.json()
        assert status_data["session_id"] == session_id

        # Check user history endpoint
        hist_resp = client.get("/api/v1/sessions/user/test_user_1/history")
        assert hist_resp.status_code == 200
        hist_data = hist_resp.json()
        assert hist_data["user_id"] == "test_user_1"


def test_generate_ai_topic_endpoint():
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/topics/generate",
            json={
                "user_id": "test_user_ai",
                "preferred_category": "Critical thinking",
                "preferred_difficulty": "Advanced",
                "preferred_framework": "BLUF",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["category"] == "Critical thinking"
        assert data["difficulty"] == "Advanced"
        assert data["suggested_framework"] == "BLUF (Bottom Line Up Front)"
        assert data["is_active"] is False
        assert data["title"]
        assert data["prompt"]

        # Seeded daily shuffle continues returning active seeded topics
        daily_resp = client.get("/api/v1/topics/daily", params={"user_id": "test_user_ai"})
        assert daily_resp.status_code == 200
        assert daily_resp.json()["is_active"] is True


def test_get_user_metrics_aggregation():
    from datetime import datetime, timedelta, timezone
    from db.session import SessionLocal
    from models.user import User
    from models.session import PracticeSession
    from models.evaluation import SpeechEvaluation

    uid = "test_metrics_user"
    now = datetime.now(timezone.utc)
    day_recent = now - timedelta(days=2)
    day_old = now - timedelta(days=20)

    db = SessionLocal()
    try:
        if not db.get(User, uid):
            db.add(User(id=uid, full_name="Metrics Tester"))
            db.flush()

        # Two sessions on same recent day -> should sum minutes & average trend metrics
        for idx, (dur, wpm, overall, clarity, fillers) in enumerate([
            (90.0, 140.0, 80, 84, 2),
            (150.0, 120.0, 70, 76, 4),
        ]):
            sid = f"metrics_sess_recent_{idx}"
            if not db.get(PracticeSession, sid):
                db.add(PracticeSession(
                    id=sid,
                    user_id=uid,
                    audio_url="/uploads/test.wav",
                    duration_seconds=dur,
                    status="completed",
                    created_at=day_recent,
                ))
                db.add(SpeechEvaluation(
                    id=f"metrics_eval_recent_{idx}",
                    session_id=sid,
                    overall_score=overall,
                    clarity_score=clarity,
                    speaking_rate_wpm=wpm,
                    filler_words_count=fillers,
                ))

        # One older session outside 7d window, inside 30d window
        sid_old = "metrics_sess_old"
        if not db.get(PracticeSession, sid_old):
            db.add(PracticeSession(
                id=sid_old,
                user_id=uid,
                audio_url="/uploads/test.wav",
                duration_seconds=180.0,
                status="completed",
                created_at=day_old,
            ))
            db.add(SpeechEvaluation(
                id="metrics_eval_old",
                session_id=sid_old,
                overall_score=60,
                clarity_score=65,
                speaking_rate_wpm=110.0,
                filler_words_count=6,
            ))
        db.commit()
    finally:
        db.close()

    with TestClient(app) as client:
        resp_7 = client.get(f"/api/v1/sessions/user/{uid}/metrics", params={"days": 7})
        assert resp_7.status_code == 200
        d7 = resp_7.json()
        assert len(d7["practice_minutes"]) == 7
        assert len(d7["trends"]) == 1
        assert d7["trends"][0]["words_per_minute"] == 130.0
        assert d7["trends"][0]["overall_score"] == 75.0
        assert d7["trends"][0]["clarity_score"] == 80.0
        assert d7["trends"][0]["filler_words"] == 3.0
        assert d7["trends"][0]["session_count"] == 2
        recent_bar = next(p for p in d7["practice_minutes"] if p["date"] == day_recent.date().isoformat())
        assert recent_bar["minutes"] == 4.0

        resp_30 = client.get(f"/api/v1/sessions/user/{uid}/metrics", params={"days": 30})
        assert resp_30.status_code == 200
        d30 = resp_30.json()
        assert len(d30["practice_minutes"]) == 30
        assert len(d30["trends"]) == 2

        resp_all = client.get(f"/api/v1/sessions/user/{uid}/metrics")
        assert resp_all.status_code == 200
        dall = resp_all.json()
        assert dall["days"] is None
        assert len(dall["trends"]) == 2


def test_exercise_topics_and_custom_prompt():
    with TestClient(app) as client:
        for ex_type, expected_prep, expected_speak in [
            ("speech_enhancer", 30, 90),
            ("introduction_builder", 20, 60),
            ("story_builder", 30, 120),
        ]:
            resp = client.get("/api/v1/topics/daily", params={"exercise_type": ex_type})
            assert resp.status_code == 200
            data = resp.json()
            assert data["exercise_type"] == ex_type
            assert data["prep_time_seconds"] == expected_prep
            assert data["speaking_time_seconds"] == expected_speak

        cats_resp = client.get("/api/v1/topics/categories", params={"exercise_type": "introduction_builder"})
        assert cats_resp.status_code == 200
        cat_names = [c["name"] for c in cats_resp.json()]
        assert "Job Interview" in cat_names


def test_exercise_filtered_history_and_metrics():
    from datetime import datetime, timezone
    from db.session import SessionLocal
    from models.user import User
    from models.topic import Topic
    from models.session import PracticeSession
    from models.evaluation import SpeechEvaluation

    uid = "test_ex_filter_user"
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        if not db.get(User, uid):
            db.add(User(id=uid, full_name="Filter Tester"))
            db.flush()

        story_topic = Topic(
            exercise_type="story_builder",
            category="Small Win",
            title="Test Story Topic",
            prompt="Share a small win.",
            difficulty="Beginner",
            prep_time_seconds=30,
            speaking_time_seconds=120,
            is_active=False,
        )
        enhancer_topic = Topic(
            exercise_type="speech_enhancer",
            category="10-year-old",
            title="Test Enhancer Topic",
            prompt="Explain gravity simply.",
            difficulty="Beginner",
            prep_time_seconds=30,
            speaking_time_seconds=90,
            is_active=False,
        )
        db.add_all([story_topic, enhancer_topic])
        db.flush()

        if not db.get(PracticeSession, "filter_sess_story"):
            db.add(PracticeSession(
                id="filter_sess_story",
                user_id=uid,
                topic_id=story_topic.id,
                audio_url="/uploads/test.wav",
                duration_seconds=90.0,
                status="completed",
                created_at=now,
            ))
            db.add(SpeechEvaluation(
                id="filter_eval_story",
                session_id="filter_sess_story",
                exercise_type="story_builder",
                overall_score=82,
                dimension_scores=[
                    {"key": "narrative_structure", "label": "Narrative structure", "weight": 30, "score": 85},
                    {"key": "coherence", "label": "Coherence", "weight": 20, "score": 80},
                    {"key": "engagement", "label": "Engagement", "weight": 20, "score": 82},
                    {"key": "specificity", "label": "Specificity", "weight": 15, "score": 78},
                    {"key": "impact", "label": "Impact", "weight": 15, "score": 84},
                ],
                speaking_rate_wpm=138.0,
                filler_words_count=1,
            ))

        if not db.get(PracticeSession, "filter_sess_enhancer"):
            db.add(PracticeSession(
                id="filter_sess_enhancer",
                user_id=uid,
                topic_id=enhancer_topic.id,
                audio_url="/uploads/test.wav",
                duration_seconds=60.0,
                status="completed",
                created_at=now,
            ))
            db.add(SpeechEvaluation(
                id="filter_eval_enhancer",
                session_id="filter_sess_enhancer",
                exercise_type="speech_enhancer",
                overall_score=76,
                dimension_scores=[
                    {"key": "clarity", "label": "Clarity", "weight": 35, "score": 80},
                    {"key": "simplicity", "label": "Simplicity", "weight": 25, "score": 74},
                    {"key": "conciseness", "label": "Conciseness", "weight": 20, "score": 72},
                    {"key": "logical_flow", "label": "Logical flow", "weight": 20, "score": 76},
                ],
                speaking_rate_wpm=132.0,
                filler_words_count=2,
            ))
        db.commit()
    finally:
        db.close()

    with TestClient(app) as client:
        hist_story = client.get(
            f"/api/v1/sessions/user/{uid}/history",
            params={"exercise_type": "story_builder"},
        )
        assert hist_story.status_code == 200
        hs = hist_story.json()
        assert hs["total_sessions"] == 1
        assert hs["recent_sessions"][0]["id"] == "filter_sess_story"
        dim_names = [d["dimension"] for d in hs["dimension_progression"]]
        assert dim_names == ["Narrative structure", "Coherence", "Engagement", "Specificity", "Impact"]

        metrics_enh = client.get(
            f"/api/v1/sessions/user/{uid}/metrics",
            params={"days": 7, "exercise_type": "speech_enhancer"},
        )
        assert metrics_enh.status_code == 200
        me = metrics_enh.json()
        assert len(me["trends"]) == 1
        assert me["trends"][0]["overall_score"] == 76.0


def test_fields_filtering_and_generation():
    with TestClient(app) as client:
        fields_resp = client.get("/api/v1/topics/fields")
        assert fields_resp.status_code == 200
        field_names = [f["name"] for f in fields_resp.json()]
        assert "Technology" in field_names

        for ex_type in ("timed_speaking", "speech_enhancer"):
            daily_resp = client.get(
                "/api/v1/topics/daily",
                params={"exercise_type": ex_type, "field": "Technology"},
            )
            assert daily_resp.status_code == 200
            daily = daily_resp.json()
            assert daily["exercise_type"] == ex_type
            assert daily["field"] == "Technology"

        ai_resp = client.post(
            "/api/v1/topics/generate",
            json={
                "user_id": "test_user_field",
                "exercise_type": "speech_enhancer",
                "preferred_category": "Non-technical friend",
                "preferred_field": "Technology",
                "preferred_difficulty": "Intermediate",
            },
        )
        assert ai_resp.status_code == 200
        ai_data = ai_resp.json()
        assert ai_data["field"] == "Technology"
        assert ai_data["category"] == "Non-technical friend"
