import json
import re
from functools import lru_cache
from pathlib import Path
from openai import AsyncOpenAI
from core.config import settings
from services.exercise_config import (
    EXERCISE_META,
    EXERCISE_RUBRICS,
    normalize_exercise_type,
)

PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"


@lru_cache
def get_prompt(filename: str) -> str:
    return (PROMPTS_DIR / filename).read_text(encoding="utf-8")


class EvaluationService:
    @staticmethod
    async def evaluate_speech(
        topic_title: str,
        topic_prompt: str,
        topic_category: str,
        transcript: str,
        acoustic_metrics: dict,
        transcription_metrics: dict,
        previous_evaluation: dict | None = None,
        exercise_type: str | None = None,
    ) -> dict:
        """
        Evaluates speech using exercise-specific weighted dimensions, combining Librosa acoustics and transcript.
        Calls OpenAI if key available, otherwise uses calibrated heuristic evaluator.
        """
        ex_type = normalize_exercise_type(exercise_type)
        result = None
        if settings.OPENAI_API_KEY:
            try:
                result = await EvaluationService._call_openai(
                    topic_title=topic_title,
                    topic_prompt=topic_prompt,
                    topic_category=topic_category,
                    transcript=transcript,
                    acoustic_metrics=acoustic_metrics,
                    transcription_metrics=transcription_metrics,
                    previous_evaluation=previous_evaluation,
                    exercise_type=ex_type,
                )
            except Exception as e:
                print(f"[EvaluationService] OpenAI API error: {e}. Falling back to heuristic engine.")

        if result is None:
            result = EvaluationService._heuristic_evaluation(
                topic_prompt=topic_prompt,
                transcript=transcript,
                acoustic_metrics=acoustic_metrics,
                transcription_metrics=transcription_metrics,
                previous_evaluation=previous_evaluation,
                exercise_type=ex_type,
            )

        return EvaluationService._finalize_evaluation(
            result,
            transcription_metrics.get("word_timings") or [],
            exercise_type=ex_type,
        )

    @staticmethod
    async def _call_openai(
        topic_title: str,
        topic_prompt: str,
        topic_category: str,
        transcript: str,
        acoustic_metrics: dict,
        transcription_metrics: dict,
        previous_evaluation: dict | None = None,
        exercise_type: str | None = None,
    ) -> dict | None:
        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        ex_type = normalize_exercise_type(exercise_type)
        meta = EXERCISE_META[ex_type]
        rubric = EXERCISE_RUBRICS[ex_type]

        system_prompt = get_prompt("speech_evaluation_system.md")
        user_template = get_prompt("speech_evaluation_user.md")

        prev_session_str = json.dumps(previous_evaluation) if previous_evaluation else "None (First session)"
        user_content = (
            user_template
            .replace("{topic_title}", str(topic_title))
            .replace("{topic_category}", str(topic_category))
            .replace("{topic_prompt}", str(topic_prompt))
            .replace("{transcript}", str(transcript))
            .replace("{duration_seconds}", str(acoustic_metrics.get("duration_seconds")))
            .replace("{speaking_rate_wpm}", str(transcription_metrics.get("speaking_rate_wpm")))
            .replace("{pause_count}", str(acoustic_metrics.get("pause_count")))
            .replace("{long_pauses_duration}", str(acoustic_metrics.get("long_pauses_duration")))
            .replace("{filler_words_count}", str(transcription_metrics.get("filler_words_count")))
            .replace("{filler_words_list}", str(transcription_metrics.get("filler_words_list")))
            .replace("{volume_variation_score}", str(acoustic_metrics.get("volume_variation_score")))
            .replace("{vocal_steadiness_score}", str(acoustic_metrics.get("vocal_steadiness_score")))
            .replace("{previous_session}", prev_session_str)
        )

        if ex_type != "timed_speaking":
            rubric_lines = "\n".join(
                f"- {d['key']} ({d['label']}, {d['weight']}%): {d['description']}"
                for d in rubric
            )
            user_content = (
                f"Exercise Mode: {meta['name']} ({ex_type})\n"
                f"Skill Focus: {meta['skill']}\n"
                f"Objective: {meta['objective']}\n"
                f"Weighted Grading Rubric (score each 0-100 in a `dimension_scores_map` JSON object AND compute weighted `overall_score`):\n"
                f"{rubric_lines}\n"
                f"Also include `suggested_improvement` (one concrete, actionable next-step sentence).\n\n"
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
    def _heuristic_evaluation(
        topic_prompt: str,
        transcript: str,
        acoustic_metrics: dict,
        transcription_metrics: dict,
        previous_evaluation: dict | None = None,
        exercise_type: str | None = None,
    ) -> dict:
        ex_type = normalize_exercise_type(exercise_type)
        words = transcript.lower().split()
        total_words = max(len(words), 1)
        lower_text = transcript.lower()

        # 1. Fluency Score (penalize fillers and long pauses)
        filler_count = transcription_metrics.get("filler_words_count", 0)
        filler_ratio = filler_count / total_words
        pause_count = acoustic_metrics.get("pause_count", 0)
        long_pause_dur = acoustic_metrics.get("long_pauses_duration", 0.0)

        fluency_penalty = min(filler_ratio * 150 + (long_pause_dur * 4), 45.0)
        fluency_score = int(max(95.0 - fluency_penalty, 40.0))

        # 2. Vocabulary Score (Type-Token Ratio and length)
        unique_words = set(words)
        ttr = len(unique_words) / total_words
        avg_len = sum(len(w) for w in words) / total_words
        vocabulary_score = int(min(max(ttr * 65 + avg_len * 5 + 30, 45.0), 96.0))

        # 3. Relevance Score (overlap with topic keywords)
        prompt_keywords = {w.lower() for w in topic_prompt.split() if len(w) > 3}
        matches = sum(1 for kw in prompt_keywords if kw in lower_text)
        overlap_ratio = matches / max(len(prompt_keywords), 1)
        relevance_score = int(min(max(overlap_ratio * 40 + 60, 50.0), 98.0))

        # 4. Structure Score (presence of transition / framework markers)
        structure_markers = ["first", "second", "because", "for example", "instance", "therefore", "in conclusion", "summarize", "point", "reason"]
        marker_hits = sum(1 for m in structure_markers if m in lower_text)
        structure_score = int(min(60 + marker_hits * 8, 95))

        # 5. Grammar & Clarity
        clarity_score = int((relevance_score * 0.4) + (structure_score * 0.3) + (fluency_score * 0.3))
        grammar_score = int(min(max(82 + (avg_len * 2) - (filler_ratio * 20), 55), 96))

        # 6. Confidence & Delivery (WPM proximity to 140 WPM, volume dynamics, vocal steadiness)
        wpm = transcription_metrics.get("speaking_rate_wpm", 135.0)
        wpm_diff = abs(wpm - 140.0)
        wpm_score = max(100 - (wpm_diff * 0.8), 50)
        steadiness = acoustic_metrics.get("vocal_steadiness_score", 75.0)
        vol_dyn = acoustic_metrics.get("volume_variation_score", 70.0)
        confidence_score = int((wpm_score * 0.4) + (steadiness * 0.3) + (vol_dyn * 0.3))

        # Exercise-specific heuristics & weighted overall score
        if ex_type == "speech_enhancer":
            analogy_hits = sum(1 for m in ("like", "imagine", "think of", "for example", "for instance", "similar to", "just like") if m in lower_text)
            long_word_ratio = sum(1 for w in words if len(w) >= 10) / total_words
            simplicity_score = int(min(max(82 + analogy_hits * 5 - long_word_ratio * 110, 48), 96))
            conciseness_score = int(min(max(fluency_score * 0.65 + (1 - min(total_words / 280, 0.4)) * 35, 48), 95))
            logical_flow_score = int(min(max(structure_score * 0.7 + clarity_score * 0.3, 50), 96))
            dim_map = {
                "clarity": clarity_score,
                "simplicity": simplicity_score,
                "conciseness": conciseness_score,
                "logical_flow": logical_flow_score,
            }
            suggested_improvement = (
                "Anchor your explanation with one concrete everyday analogy early, then trim any multi-clause jargon."
                if simplicity_score < 78
                else "Keep your plain-language comparison crisp and close with a one-sentence summary."
            )
        elif ex_type == "introduction_builder":
            natural_markers = sum(1 for m in ("i'm", "i am", "currently", "lately", "excited", "love", "enjoy", "helping", "building") if m in lower_text)
            authenticity_score = int(min(max(70 + natural_markers * 5 - filler_ratio * 40, 48), 95))
            conciseness_score = int(min(max(86 - max(total_words - 165, 0) * 0.25 - filler_count * 2, 48), 96))
            dim_map = {
                "structure": structure_score,
                "relevance": relevance_score,
                "confidence": confidence_score,
                "authenticity": authenticity_score,
                "conciseness": conciseness_score,
            }
            suggested_improvement = (
                "Open with a clear hook about what you focus on, connect it to this setting, and trim extra background details."
            )
        elif ex_type == "story_builder":
            story_markers = sum(1 for m in ("when", "then", "suddenly", "realized", "learned", "changed", "after", "finally", "felt") if m in lower_text)
            narrative_structure_score = int(min(max(62 + marker_hits * 5 + story_markers * 4, 48), 96))
            coherence_score = int(min(max((structure_score + clarity_score) * 0.5, 50), 95))
            engagement_score = int(min(max(confidence_score * 0.5 + vol_dyn * 0.3 + story_markers * 3, 50), 96))
            specificity_score = int(min(max(vocabulary_score * 0.65 + (1 if any(c.isdigit() for c in transcript) else 0) * 10 + 20, 48), 95))
            impact_markers = sum(1 for m in ("learned", "taught", "takeaway", "realized", "now i", "changed") if m in lower_text)
            impact_score = int(min(max(64 + impact_markers * 9 + overlap_ratio * 15, 48), 96))
            dim_map = {
                "narrative_structure": narrative_structure_score,
                "coherence": coherence_score,
                "engagement": engagement_score,
                "specificity": specificity_score,
                "impact": impact_score,
            }
            suggested_improvement = (
                "End your story by explaining what you learned or how the experience changed your approach."
                if impact_score < 80
                else "Sharpen the sensory detail in your turning point so the listener pictures the scene right away."
            )
        else:
            dim_map = {
                "clarity": clarity_score,
                "structure": structure_score,
                "fluency": fluency_score,
                "vocabulary": vocabulary_score,
                "grammar": grammar_score,
                "relevance": relevance_score,
                "confidence": confidence_score,
            }
            if filler_count > 2:
                suggested_improvement = (
                    f"Focus on replacing your {filler_count} filler words with brief silent pauses between points. "
                    "Slowing slightly before transitions will make your core argument land with sharper authority."
                )
            elif structure_score < 76:
                suggested_improvement = (
                    "State your main point in the opening sentence and signal transitions explicitly with phrases like 'first' or 'for example'. "
                    "Closing with a one-sentence summary will tie your reasoning together cleanly."
                )
            elif long_pause_dur > 1.5:
                suggested_improvement = (
                    "Outline two supporting points during prep so you can move smoothly from idea to example without long mid-sentence pauses. "
                    "Keep your pacing steady around 135-150 WPM as you close."
                )
            else:
                suggested_improvement = (
                    "Anchor each main reason with one concrete, specific example so your point feels tangible. "
                    "End on a crisp concluding sentence that echoes your opening stance."
                )

        rubric = EXERCISE_RUBRICS[ex_type]
        overall_score = int(sum(dim_map[d["key"]] * (d["weight"] / 100.0) for d in rubric))

        sentences = [
            s.strip()
            for s in re.split(r"(?<=[.!?])\s+", transcript.strip())
            if s.strip()
        ] or ([transcript.strip()] if transcript.strip() else [])

        def _sentence_at(idx: int) -> str:
            return sentences[min(idx, len(sentences) - 1)] if sentences else ""

        filler_tokens = {"um", "uh", "er", "ah", "like", "literally", "actually", "basically", "so"}
        filler_sentence = next(
            (s for s in sentences if any(re.sub(r"[^\w]", "", w).lower() in filler_tokens for w in s.split())),
            _sentence_at(1),
        )
        example_sentence = next(
            (s for s in sentences if any(k in s.lower() for k in ("for example", "for instance", "because", "in my"))),
            _sentence_at(2),
        )

        strengths = [
            f"Strong relevance to the prompt with {relevance_score}% alignment.",
            f"Maintained an optimal speaking pace of {wpm} WPM.",
            "Vocal steadiness and inflection provided natural confidence.",
        ]

        improvements = []
        if filler_count > 2:
            improvements.append({
                "issue": f"Noticed {filler_count} filler words interrupting transitional phrasing.",
                "quote": filler_sentence,
            })
        else:
            improvements.append({
                "issue": "Tighten transitional phrasing so each clause advances your core point.",
                "quote": _sentence_at(1),
            })

        if long_pause_dur > 1.5:
            improvements.append({
                "issue": f"Detected {long_pause_dur}s of hesitation pauses; pause silently instead of trailing off.",
                "quote": _sentence_at(len(sentences) // 2),
            })
        else:
            improvements.append({
                "issue": "Replace broad phrasing with a sharper outcome or specific detail.",
                "quote": _sentence_at(len(sentences) - 1),
            })

        transcript_analysis = []
        if sentences:
            transcript_analysis.append({
                "label": "Opening — clear" if clarity_score >= 70 else "Opening — broad",
                "category": "strength" if clarity_score >= 70 else "improve",
                "quote": sentences[0],
                "note": "" if clarity_score >= 70 else "Lead with your direct claim in the first sentence.",
            })
        if len(sentences) >= 2:
            transcript_analysis.append({
                "label": "Vague explanation" if filler_count <= 2 else "Filler phrasing",
                "category": "improve",
                "quote": filler_sentence if filler_count > 0 else sentences[1],
                "note": "Suggestion: Replace abstract phrases with a concrete action, outcome, or example.",
            })
        if len(sentences) >= 3:
            has_example = any(k in example_sentence.lower() for k in ("for example", "for instance", "because", "in my"))
            transcript_analysis.append({
                "label": "Strong example" if has_example else "Repeated idea",
                "category": "strength" if has_example else "improve",
                "quote": example_sentence,
                "note": "This makes your reasoning tangible." if has_example else "Advance the argument with fresh evidence instead of restating the claim.",
            })
        if len(sentences) >= 4:
            transcript_analysis.append({
                "label": "Closing takeaway" if structure_score >= 70 else "Abrupt ending",
                "category": "strength" if structure_score >= 70 else "improve",
                "quote": sentences[-1],
                "note": "Ties your main point back to the prompt." if structure_score >= 70 else "End with a decisive takeaway instead of trailing off.",
            })

        comparison = None
        if previous_evaluation:
            prev_overall = previous_evaluation.get("overall_score", 70)
            diff = overall_score - prev_overall
            direction = "increased" if diff >= 0 else "adjusted"
            comparison = f"Overall score {direction} by {abs(diff)} points compared to your last session. Fluency and structure show steady growth."

        if overall_score >= 80:
            overall_message = f"Strong articulation at {wpm} WPM with clear structure and relevant support."
        elif overall_score >= 65:
            overall_message = f"Solid delivery at {wpm} WPM; tightening transitions and filler phrasing will sharpen clarity."
        else:
            overall_message = "Good practice round; focus on anchoring one clear point and reducing hesitation pauses."

        result = {
            "exercise_type": ex_type,
            "overall_score": overall_score,
            "overall_message": overall_message,
            "dimension_scores_map": dim_map,
            "clarity_score": clarity_score,
            "structure_score": structure_score,
            "fluency_score": fluency_score,
            "vocabulary_score": vocabulary_score,
            "grammar_score": grammar_score,
            "relevance_score": relevance_score,
            "confidence_score": confidence_score,
            "strengths": strengths,
            "improvements": improvements,
            "suggested_improvement": suggested_improvement,
            "transcript_analysis": transcript_analysis,
            "comparison_to_previous": comparison,
        }
        return EvaluationService._finalize_evaluation(
            result,
            transcription_metrics.get("word_timings") or [],
            exercise_type=ex_type,
        )

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        return [tok for tok in (re.sub(r"[^\w]", "", w).lower() for w in text.split()) if tok]

    @staticmethod
    def _match_quote_timing(quote: str | None, word_timings: list[dict]) -> tuple[float | None, float | None]:
        """Find best matching (start, end) seconds in word_timings for a transcript quote."""
        if not quote or not word_timings:
            return None, None

        wt_words = [
            w.get("word") or re.sub(r"[^\w]", "", str(w.get("punctuated_word", ""))).lower()
            for w in word_timings
        ]
        segments = [seg.strip() for seg in re.split(r"\.{3,}|…", quote) if seg.strip()]
        first_tokens = EvaluationService._tokenize(segments[0] if segments else quote)
        if not first_tokens:
            return None, None

        anchor = first_tokens[: min(len(first_tokens), 6)]
        start_idx: int | None = None

        # Exact contiguous anchor match first
        for i in range(len(wt_words) - len(anchor) + 1):
            if wt_words[i : i + len(anchor)] == anchor:
                start_idx = i
                break

        # Fuzzy window fallback when transcription punctuation/contractions differ slightly
        if start_idx is None:
            win = len(anchor)
            anchor_set = set(anchor)
            best_ratio = 0.0
            for i in range(max(len(wt_words) - win + 1, 1)):
                slice_words = wt_words[i : i + win]
                overlap = sum(1 for w in slice_words if w in anchor_set)
                ratio = overlap / len(anchor)
                if ratio > best_ratio and ratio >= 0.6:
                    best_ratio = ratio
                    start_idx = i

        if start_idx is None:
            return None, None

        end_idx = min(start_idx + len(first_tokens) - 1, len(word_timings) - 1)
        if len(segments) > 1:
            last_tokens = EvaluationService._tokenize(segments[-1])
            tail = last_tokens[-min(len(last_tokens), 4) :] if last_tokens else []
            if tail:
                for j in range(start_idx, len(wt_words) - len(tail) + 1):
                    if wt_words[j : j + len(tail)] == tail:
                        end_idx = j + len(tail) - 1
                        break

        return (
            round(float(word_timings[start_idx].get("start", 0.0)), 2),
            round(float(word_timings[end_idx].get("end", 0.0)), 2),
        )

    @staticmethod
    def _finalize_evaluation(
        result: dict,
        word_timings: list[dict],
        exercise_type: str | None = None,
    ) -> dict:
        """Normalizes improvements, transcript_analysis, and weighted dimension_scores."""
        ex_type = normalize_exercise_type(exercise_type or result.get("exercise_type"))
        result["exercise_type"] = ex_type
        result.pop("suggested_framework", None)
        result.pop("framework_advice", None)
        if "overall_message" in result and result["overall_message"] is not None:
            result["overall_message"] = str(result["overall_message"]).strip() or None
        if "suggested_improvement" in result and result["suggested_improvement"] is not None:
            result["suggested_improvement"] = str(result["suggested_improvement"]).strip() or None

        # Normalize weighted dimension_scores from dimension_scores_map or legacy score fields
        rubric = EXERCISE_RUBRICS[ex_type]
        raw_map = result.pop("dimension_scores_map", None) or {}
        if not isinstance(raw_map, dict):
            raw_map = {}

        fallback_overall = int(result.get("overall_score", 75) or 75)
        dimension_scores = []
        for spec in rubric:
            key = spec["key"]
            raw_val = raw_map.get(key)
            if raw_val is None:
                raw_val = result.get(f"{key}_score")
            if raw_val is None:
                raw_val = fallback_overall
            score = max(0, min(100, int(round(float(raw_val)))))
            dimension_scores.append({
                "key": key,
                "label": spec["label"],
                "weight": spec["weight"],
                "score": score,
                "description": spec["description"],
            })
        result["dimension_scores"] = dimension_scores

        if ex_type != "timed_speaking" and dimension_scores:
            result["overall_score"] = int(
                round(sum(d["score"] * (d["weight"] / 100.0) for d in dimension_scores))
            )
            by_key = {d["key"]: d["score"] for d in dimension_scores}
            if ex_type == "speech_enhancer":
                result.setdefault("clarity_score", by_key.get("clarity", fallback_overall))
                result.setdefault("structure_score", by_key.get("logical_flow", fallback_overall))
                result.setdefault("fluency_score", by_key.get("conciseness", fallback_overall))
                result.setdefault("vocabulary_score", by_key.get("simplicity", fallback_overall))
                result.setdefault("grammar_score", by_key.get("clarity", fallback_overall))
                result.setdefault("relevance_score", by_key.get("clarity", fallback_overall))
                result.setdefault("confidence_score", fallback_overall)
            elif ex_type == "introduction_builder":
                result.setdefault("clarity_score", by_key.get("conciseness", fallback_overall))
                result.setdefault("structure_score", by_key.get("structure", fallback_overall))
                result.setdefault("fluency_score", by_key.get("conciseness", fallback_overall))
                result.setdefault("vocabulary_score", by_key.get("authenticity", fallback_overall))
                result.setdefault("grammar_score", by_key.get("structure", fallback_overall))
                result.setdefault("relevance_score", by_key.get("relevance", fallback_overall))
                result.setdefault("confidence_score", by_key.get("confidence", fallback_overall))
            elif ex_type == "story_builder":
                result.setdefault("clarity_score", by_key.get("coherence", fallback_overall))
                result.setdefault("structure_score", by_key.get("narrative_structure", fallback_overall))
                result.setdefault("fluency_score", by_key.get("engagement", fallback_overall))
                result.setdefault("vocabulary_score", by_key.get("specificity", fallback_overall))
                result.setdefault("grammar_score", by_key.get("coherence", fallback_overall))
                result.setdefault("relevance_score", by_key.get("impact", fallback_overall))
                result.setdefault("confidence_score", by_key.get("engagement", fallback_overall))

        normalized_improvements = []
        for item in result.get("improvements") or []:
            if isinstance(item, dict):
                issue = str(item.get("issue") or item.get("text") or "").strip()
                quote = str(item.get("quote") or "").strip() or None
            else:
                issue = str(item).strip()
                quote = None
            if not issue:
                continue
            start, end = EvaluationService._match_quote_timing(quote, word_timings)
            normalized_improvements.append({
                "issue": issue,
                "quote": quote,
                "start": start,
                "end": end,
            })
        result["improvements"] = normalized_improvements

        normalized_analysis = []
        for seg in result.get("transcript_analysis") or []:
            if not isinstance(seg, dict):
                continue
            label = str(seg.get("label") or "").strip()
            quote = str(seg.get("quote") or "").strip()
            if not label or not quote:
                continue
            raw_cat = str(seg.get("category") or "improve").lower()
            category = "strength" if raw_cat in ("strength", "positive", "good") else "improve"
            note = str(seg.get("note") or "").strip() or None
            start, end = EvaluationService._match_quote_timing(quote, word_timings)
            normalized_analysis.append({
                "label": label,
                "category": category,
                "quote": quote,
                "note": note,
                "start": start,
                "end": end,
            })
        result["transcript_analysis"] = normalized_analysis

        return result


evaluation_service = EvaluationService()
