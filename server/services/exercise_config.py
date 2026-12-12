"""Central definitions for Clario exercise types, defaults, contexts, and evaluation rubrics."""

from typing import TypedDict


class DimensionSpec(TypedDict):
    key: str
    label: str
    weight: int
    description: str


class ExerciseMeta(TypedDict):
    id: str
    name: str
    skill: str
    objective: str
    prep_time_seconds: int
    speaking_time_seconds: int
    default_framework: str
    score_title: str


VALID_EXERCISE_TYPES = (
    "timed_speaking",
    "speech_enhancer",
    "introduction_builder",
    "story_builder",
)

EXERCISE_META: dict[str, ExerciseMeta] = {
    "timed_speaking": {
        "id": "timed_speaking",
        "name": "Timed Speaking",
        "skill": "Structured impromptu articulation",
        "objective": "Organize thoughts rapidly and deliver a clear, structured spoken response.",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "default_framework": "PREP Framework (Point, Reason, Example, Point)",
        "score_title": "Overall Score",
    },
    "speech_enhancer": {
        "id": "speech_enhancer",
        "name": "Speech Enhancer",
        "skill": "Clarity and plain-language translation",
        "objective": "Explain complicated ideas in simpler, accessible language without unnecessary jargon.",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 90,
        "default_framework": "Analogy Bridge (Familiar Concept, Bridge, New Concept)",
        "score_title": "Speech Clarity Score",
    },
    "introduction_builder": {
        "id": "introduction_builder",
        "name": "Introduction Builder",
        "skill": "Situational self-introduction",
        "objective": "Introduce yourself naturally, concisely, and memorably for a specific real-world situation.",
        "prep_time_seconds": 20,
        "speaking_time_seconds": 60,
        "default_framework": "Introduction Arc (Hook, Who You Are, Value, Next Step)",
        "score_title": "Introduction Score",
    },
    "story_builder": {
        "id": "story_builder",
        "name": "Story Builder",
        "skill": "Storytelling and narrative communication",
        "objective": "Turn an ordinary experience into an engaging, coherent story with a meaningful takeaway.",
        "prep_time_seconds": 30,
        "speaking_time_seconds": 120,
        "default_framework": "STAR Method (Situation, Task, Action, Result)",
        "score_title": "Storytelling Score",
    },
}

EXERCISE_FIELDS: list[dict[str, str]] = [
    {"name": "Technology", "description": "Software, AI, systems, digital tools, and engineering."},
    {"name": "Business & Work", "description": "Leadership, strategy, startups, economics, and workplace dynamics."},
    {"name": "Science & Health", "description": "Medicine, biology, physics, climate, and mental well-being."},
    {"name": "Society & Culture", "description": "Cities, ethics, media, policy, history, and human behavior."},
    {"name": "Everyday Life", "description": "Personal habits, relationships, routines, and daily decisions."},
    {"name": "Education", "description": "Learning, teaching, skill-building, and intellectual curiosity."},
]

EXERCISE_CATEGORIES: dict[str, list[dict[str, str]]] = {
    "timed_speaking": [
        {"name": "Self-expression", "description": "Articulate personal growth, values, and core philosophies."},
        {"name": "Critical thinking", "description": "Analyze arguments, identify nuances, and think deeply."},
        {"name": "Problem-solving", "description": "Structure solutions, evaluate trade-offs, and address complexity."},
        {"name": "Storytelling", "description": "Engage listeners through narrative arcs and pivotal lessons."},
        {"name": "Professional communication", "description": "Explain technical topics clearly and persuade stakeholders."},
        {"name": "Argumentation", "description": "Defend positions with evidence and structured counter-arguments."},
        {"name": "General knowledge", "description": "Synthesize societal principles, history, and broad concepts."},
        {"name": "Spontaneous thinking", "description": "Think fast on your feet when confronted with novel prompts."},
    ],
    "speech_enhancer": [
        {"name": "10-year-old", "description": "Explain using playful everyday comparisons with zero technical jargon."},
        {"name": "Non-technical friend", "description": "Keep it conversational, intuitive, and free of insider acronyms."},
        {"name": "Busy executive", "description": "Lead with why it matters and explain the core mechanism plainly."},
        {"name": "Everyday analogy", "description": "Anchor the explanation around one concrete real-world metaphor."},
    ],
    "introduction_builder": [
        {"name": "Job Interview", "description": "Highlight relevant strengths, motivation, and role fit with calm confidence."},
        {"name": "Networking Event", "description": "Open with a memorable hook, what you do, and a natural conversation cue."},
        {"name": "Team Kickoff", "description": "Share your role, working style, and what excites you about the project."},
        {"name": "Client Pitch", "description": "Establish credibility fast and connect your expertise to client goals."},
        {"name": "Casual Social", "description": "Keep it warm, authentic, and human without sounding rehearsed."},
    ],
    "story_builder": [
        {"name": "Everyday Mishap", "description": "Turn a small routine hiccup into a vivid story with a relatable twist."},
        {"name": "Unexpected Lesson", "description": "Show how a seemingly ordinary moment reshaped how you think."},
        {"name": "Small Win", "description": "Build tension around a modest goal and make the payoff feel earned."},
        {"name": "Turning Point", "description": "Capture a subtle shift in perspective using concrete sensory details."},
    ],
}

EXERCISE_RUBRICS: dict[str, list[DimensionSpec]] = {
    "timed_speaking": [
        {"key": "clarity", "label": "Clarity", "weight": 20, "description": "How clearly core ideas are communicated."},
        {"key": "structure", "label": "Structure", "weight": 20, "description": "Logical beginning, middle, and conclusion."},
        {"key": "fluency", "label": "Fluency", "weight": 15, "description": "Smooth flow with minimal fillers or hesitations."},
        {"key": "vocabulary", "label": "Vocabulary", "weight": 15, "description": "Word choice, precision, and variety."},
        {"key": "grammar", "label": "Grammar", "weight": 10, "description": "Sentence construction and grammatical accuracy."},
        {"key": "relevance", "label": "Relevance", "weight": 10, "description": "Direct alignment to the topic prompt."},
        {"key": "confidence", "label": "Confidence", "weight": 10, "description": "Pace, vocal steadiness, and delivery dynamics."},
    ],
    "speech_enhancer": [
        {"key": "clarity", "label": "Clarity", "weight": 35, "description": "Is the explanation understandable?"},
        {"key": "simplicity", "label": "Simplicity", "weight": 25, "description": "Does the speaker avoid unnecessary jargon?"},
        {"key": "conciseness", "label": "Conciseness", "weight": 20, "description": "Are there unnecessary repetitions or words?"},
        {"key": "logical_flow", "label": "Logical flow", "weight": 20, "description": "Are ideas presented in a coherent sequence?"},
    ],
    "introduction_builder": [
        {"key": "structure", "label": "Structure", "weight": 25, "description": "Does the introduction have a logical sequence?"},
        {"key": "relevance", "label": "Relevance", "weight": 25, "description": "Does the speaker communicate information relevant to the situation?"},
        {"key": "confidence", "label": "Confidence", "weight": 20, "description": "Does the delivery sound assured and composed?"},
        {"key": "authenticity", "label": "Authenticity", "weight": 15, "description": "Does the introduction sound natural rather than scripted?"},
        {"key": "conciseness", "label": "Conciseness", "weight": 15, "description": "Does the speaker communicate without unnecessary details?"},
    ],
    "story_builder": [
        {"key": "narrative_structure", "label": "Narrative structure", "weight": 30, "description": "Is there a clear beginning, middle, and end?"},
        {"key": "coherence", "label": "Coherence", "weight": 20, "description": "Do events connect logically?"},
        {"key": "engagement", "label": "Engagement", "weight": 20, "description": "Does the story maintain the listener's interest?"},
        {"key": "specificity", "label": "Specificity", "weight": 15, "description": "Are there concrete details and examples?"},
        {"key": "impact", "label": "Impact", "weight": 15, "description": "Does the story communicate a meaningful takeaway?"},
    ],
}


def normalize_exercise_type(exercise_type: str | None) -> str:
    if exercise_type and exercise_type.strip().lower() in EXERCISE_META:
        return exercise_type.strip().lower()
    return "timed_speaking"
