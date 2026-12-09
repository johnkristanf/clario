from typing import Any
from pydantic import BaseModel, ConfigDict


class WordTiming(BaseModel):
    word: str
    start: float
    end: float
    punctuated_word: str
    is_filler: bool = False
    is_repeated: bool = False


class PauseInterval(BaseModel):
    start: float
    end: float
    duration: float


class FillerWordStat(BaseModel):
    word: str
    count: int
    timestamps: list[float] = []


class ImprovementItem(BaseModel):
    issue: str
    quote: str | None = None
    start: float | None = None
    end: float | None = None


class TranscriptAnalysisSegment(BaseModel):
    label: str
    category: str = "improve"  # strength | improve
    quote: str
    note: str | None = None
    start: float | None = None
    end: float | None = None


class DimensionScoreItem(BaseModel):
    key: str
    label: str
    weight: int
    score: int
    description: str | None = None


class SpeechEvaluationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str
    exercise_type: str = "timed_speaking"

    # Dimension Scores
    overall_score: int
    overall_message: str | None = None
    dimension_scores: list[DimensionScoreItem] = []
    clarity_score: int
    structure_score: int
    fluency_score: int
    vocabulary_score: int
    grammar_score: int
    relevance_score: int
    confidence_score: int

    # Audio Acoustic Metrics
    speaking_rate_wpm: float
    pause_count: int
    long_pauses_duration: float
    filler_words_count: int
    filler_words_list: list[dict[str, Any]] = []
    vocal_steadiness_score: float
    volume_variation_score: float

    # Transcript & Timings
    transcript: str
    word_timings: list[dict[str, Any]] = []
    pauses: list[dict[str, Any]] = []

    # AI Guidance
    strengths: list[str] = []
    improvements: list[ImprovementItem | str] = []
    suggested_improvement: str | None = None
    transcript_analysis: list[TranscriptAnalysisSegment] = []
    comparison_to_previous: str | None = None


class EvaluationJobStatus(BaseModel):
    session_id: str
    status: str  # processing | completed | failed
    stage: str | None = None  # transcribing | analyzing_acoustics | evaluating | done
    progress: int = 0  # 0 to 100
    error_message: str | None = None
    evaluation: SpeechEvaluationResponse | None = None
