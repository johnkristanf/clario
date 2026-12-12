from types import SimpleNamespace
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from services.transcription import transcription_service
from services.evaluation import evaluation_service
from services.topic import topic_service
from db.session import SessionLocal


@pytest.mark.asyncio
async def test_transcription_deepgram_sdk_mock():
    mock_channel = MagicMock()
    mock_alt = MagicMock()
    mock_alt.transcript = "Hello world um actually"
    mock_word1 = SimpleNamespace(word="Hello", start=0.0, end=0.5, punctuated_word="Hello,")
    mock_word2 = SimpleNamespace(word="world", start=0.6, end=1.0, punctuated_word="world")
    mock_word3 = SimpleNamespace(word="um", start=1.1, end=1.3, punctuated_word="um")
    mock_word4 = SimpleNamespace(word="actually", start=1.4, end=1.8, punctuated_word="actually")
    mock_alt.words = [mock_word1, mock_word2, mock_word3, mock_word4]
    mock_channel.alternatives = [mock_alt]

    mock_resp = MagicMock()
    mock_resp.results.channels = [mock_channel]

    with patch("services.transcription.AsyncDeepgramClient") as mock_dg_cls, \
         patch("builtins.open", MagicMock()):
        mock_client = MagicMock()
        mock_client.listen.v1.media.transcribe_file = AsyncMock(return_value=mock_resp)
        mock_dg_cls.return_value = mock_client
        with patch("services.transcription.settings.DEEPGRAM_API_KEY", "fake_key"):
            res = await transcription_service._call_deepgram("dummy.m4a")
            assert res is not None
            assert res["transcript"] == "Hello world um actually"
            assert res["filler_words_count"] == 2
            assert res["word_timings"][0]["punctuated_word"] == "Hello,"


@pytest.mark.asyncio
async def test_evaluation_openai_responses_sdk_mock():
    mock_openai_resp = MagicMock()
    mock_openai_resp.output_text = '{"overall_score": 92, "clarity_score": 90}'

    with patch("services.evaluation.AsyncOpenAI") as mock_oai_cls:
        mock_oai_client = MagicMock()
        mock_oai_client.responses.create = AsyncMock(return_value=mock_openai_resp)
        mock_oai_cls.return_value = mock_oai_client
        with patch("services.evaluation.settings.OPENAI_API_KEY", "fake_key"):
            eval_res = await evaluation_service._call_openai(
                topic_title="Test",
                topic_prompt="Test prompt",
                topic_category="Category",
                transcript="Hello world",
                acoustic_metrics={"duration_seconds": 10},
                transcription_metrics={"speaking_rate_wpm": 140},
            )
            assert eval_res is not None
            assert eval_res["overall_score"] == 92
            # Verify called model
            args, kwargs = mock_oai_client.responses.create.call_args
            assert kwargs["model"] == "gpt-6-luna"
            assert kwargs["text"] == {"format": {"type": "json_object"}}
            assert "temperature" not in kwargs
            assert "json" in kwargs["input"].lower()
            assert "Clario's Master Articulation" in kwargs["instructions"]
            assert "Topic: Test (Category)" in kwargs["input"]


def test_heuristic_evaluation_fallback():
    eval_res = evaluation_service._heuristic_evaluation(
        topic_prompt="Describe your favorite project and the challenges you faced.",
        transcript="My favorite project was building a mobile application. First, we faced latency issues. Second, we solved it because of caching.",
        acoustic_metrics={"pause_count": 2, "long_pauses_duration": 0.5, "vocal_steadiness_score": 80.0, "volume_variation_score": 75.0},
        transcription_metrics={"speaking_rate_wpm": 135.0, "filler_words_count": 1},
    )
    assert eval_res is not None
    assert "vocabulary_score" in eval_res
    assert isinstance(eval_res["vocabulary_score"], int)
    assert 0 <= eval_res["vocabulary_score"] <= 100
    assert 0 <= eval_res["overall_score"] <= 100
    assert eval_res["overall_message"]
    assert eval_res["suggested_improvement"]
    assert "suggested_framework" not in eval_res
    assert "framework_advice" not in eval_res
    assert len(eval_res["improvements"]) >= 1
    assert isinstance(eval_res["improvements"][0], dict)
    assert eval_res["improvements"][0]["issue"]
    assert eval_res["improvements"][0]["quote"]
    assert len(eval_res["transcript_analysis"]) >= 2
    assert eval_res["transcript_analysis"][0]["label"]
    assert eval_res["transcript_analysis"][0]["quote"]


def test_quote_timestamp_matching():
    word_timings = [
        {"word": "i", "punctuated_word": "I", "start": 0.2, "end": 0.4},
        {"word": "think", "punctuated_word": "think", "start": 0.45, "end": 0.7},
        {"word": "clarity", "punctuated_word": "clarity", "start": 0.75, "end": 1.1},
        {"word": "matters", "punctuated_word": "matters.", "start": 1.15, "end": 1.5},
        {"word": "for", "punctuated_word": "For", "start": 2.0, "end": 2.2},
        {"word": "example", "punctuated_word": "example,", "start": 2.25, "end": 2.6},
        {"word": "testing", "punctuated_word": "testing", "start": 2.65, "end": 3.0},
        {"word": "helps", "punctuated_word": "helps.", "start": 3.05, "end": 3.4},
    ]
    finalized = evaluation_service._finalize_evaluation(
        {
            "improvements": [{"issue": "Too brief", "quote": "I think clarity matters."}],
            "transcript_analysis": [
                {
                    "label": "Strong example",
                    "category": "strength",
                    "quote": "For example, testing helps.",
                    "note": "Concrete.",
                }
            ],
            "suggested_framework": "PREP",
            "framework_advice": "Unused",
        },
        word_timings,
    )
    assert "suggested_framework" not in finalized
    assert "framework_advice" not in finalized
    assert finalized["improvements"][0]["start"] == 0.2
    assert finalized["improvements"][0]["end"] == 1.5
    assert finalized["transcript_analysis"][0]["start"] == 2.0
    assert finalized["transcript_analysis"][0]["end"] == 3.4


@pytest.mark.asyncio
async def test_topic_generation_openai_sdk_mock():
    mock_resp = MagicMock()
    mock_resp.output_text = (
        '{"category": "Storytelling", "title": "Turning Point", '
        '"prompt": "Recount a quiet decision that reshaped your year.", '
        '"suggested_framework": "STAR Method"}'
    )

    with patch("services.topic.AsyncOpenAI") as mock_oai_cls:
        mock_oai_client = MagicMock()
        mock_oai_client.responses.create = AsyncMock(return_value=mock_resp)
        mock_oai_cls.return_value = mock_oai_client
        with patch("services.topic.settings.OPENAI_API_KEY", "fake_key"):
            with SessionLocal() as db:
                topic = await topic_service.generate_ai_topic(
                    user_id="sdk_topic_user",
                    db=db,
                    preferred_category="Storytelling",
                    preferred_difficulty="Intermediate",
                    preferred_framework="SCQA",
                )
                assert topic.id is not None
                assert topic.category == "Storytelling"
                assert topic.title == "Turning Point"
                assert topic.difficulty == "Intermediate"
                assert topic.suggested_framework == "SCQA (Situation, Complication, Question, Answer)"
                assert topic.is_active is False
                _, kwargs = mock_oai_client.responses.create.call_args
                assert kwargs["text"] == {"format": {"type": "json_object"}}
                assert "temperature" not in kwargs
                assert "json" in kwargs["input"].lower()
                assert "Articulation Topic Architect" in kwargs["instructions"]
                assert "Preferred Category: Storytelling" in kwargs["input"]
                assert "Preferred Framework: SCQA (Situation, Complication, Question, Answer)" in kwargs["input"]


@pytest.mark.asyncio
async def test_topic_generation_fallback_without_key():
    with patch("services.topic.settings.OPENAI_API_KEY", None):
        with SessionLocal() as db:
            topic = await topic_service.generate_ai_topic(
                user_id="fallback_topic_user",
                db=db,
                preferred_category=None,
                preferred_difficulty="Beginner",
                preferred_framework="Pyramid Principle",
            )
            assert topic.id is not None
            assert topic.difficulty == "Beginner"
            assert topic.suggested_framework == "Pyramid Principle (Core Recommendation, 3 Pillars, Evidence)"
            assert topic.is_active is False
            assert topic.prompt


@pytest.mark.parametrize(
    "exercise_type,expected_keys",
    [
        ("speech_enhancer", ["clarity", "simplicity", "conciseness", "logical_flow"]),
        ("introduction_builder", ["structure", "relevance", "confidence", "authenticity", "conciseness"]),
        ("story_builder", ["narrative_structure", "coherence", "engagement", "specificity", "impact"]),
    ],
)
def test_exercise_heuristic_rubrics(exercise_type, expected_keys):
    res = evaluation_service._heuristic_evaluation(
        topic_prompt="Explain or share a clear structured response for this prompt.",
        transcript="Think of it like a library. First, I learned something useful because of a small mistake, and now I apply it every day.",
        acoustic_metrics={
            "pause_count": 1,
            "long_pauses_duration": 0.0,
            "vocal_steadiness_score": 82.0,
            "volume_variation_score": 78.0,
        },
        transcription_metrics={"speaking_rate_wpm": 138.0, "filler_words_count": 0},
        exercise_type=exercise_type,
    )
    assert res["exercise_type"] == exercise_type
    assert [d["key"] for d in res["dimension_scores"]] == expected_keys
    assert sum(d["weight"] for d in res["dimension_scores"]) == 100
    assert res["suggested_improvement"]
    expected_overall = int(round(sum(d["score"] * (d["weight"] / 100.0) for d in res["dimension_scores"])))
    assert res["overall_score"] == expected_overall


@pytest.mark.asyncio
async def test_topic_generation_exercise_type_fallback():
    with patch("services.topic.settings.OPENAI_API_KEY", None):
        with SessionLocal() as db:
            topic = await topic_service.generate_ai_topic(
                user_id="fallback_enhancer_user",
                db=db,
                preferred_difficulty="Intermediate",
                exercise_type="speech_enhancer",
            )
            assert topic.exercise_type == "speech_enhancer"
            assert topic.prep_time_seconds == 30
            assert topic.speaking_time_seconds == 90
            assert topic.is_active is False


def test_curated_topics_thirty_per_category_difficulty():
    from collections import Counter
    from db.seed import CURATED_TOPICS, seed_topics
    from services.exercise_config import EXERCISE_CATEGORIES

    counts = Counter(
        (item.get("exercise_type", "timed_speaking"), item["category"], item["difficulty"])
        for item in CURATED_TOPICS
    )
    for ex_type, cats in EXERCISE_CATEGORIES.items():
        for cat in cats:
            for diff in ("Beginner", "Intermediate", "Advanced"):
                assert counts[(ex_type, cat["name"], diff)] >= 30

    with SessionLocal() as db:
        seed_topics(db)
        assert seed_topics(db) == 0


@pytest.mark.asyncio
async def test_storage_extracts_audio_from_mp4_upload(tmp_path):
    from services.storage import storage_service, _get_ffmpeg_exe
    import subprocess

    ffmpeg_exe = _get_ffmpeg_exe()
    if not ffmpeg_exe:
        pytest.skip("ffmpeg not available")

    sample_mp4 = tmp_path / "sample.mp4"
    subprocess.run(
        [
            ffmpeg_exe,
            "-y",
            "-nostdin",
            "-f", "lavfi",
            "-i", "sine=frequency=440:duration=0.5",
            "-f", "lavfi",
            "-i", "color=c=black:s=160x120:d=0.5",
            "-c:v", "mpeg4",
            "-c:a", "aac",
            "-shortest",
            str(sample_mp4),
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )

    with patch("services.storage.settings.UPLOAD_DIR", str(tmp_path)), \
         patch("services.storage.settings.SUPABASE_URL", None):
        public_url, local_path = await storage_service.save_audio_file(
            sample_mp4.read_bytes(), "self_video.mp4"
        )
        assert public_url.startswith("/uploads/")
        assert public_url.endswith(".m4a")
        assert local_path.endswith(".m4a")


