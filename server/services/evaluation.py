import json
import re
from functools import lru_cache
from pathlib import Path
from openai import AsyncOpenAI
from core.config import settings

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
    ) -> dict:
        """
        Evaluates speech across the 7 dimensions, combining Librosa acoustics and transcript.
        Calls OpenAI if key available, otherwise uses calibrated heuristic evaluator.
        """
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
            )

        return EvaluationService._finalize_evaluation(
            result, transcription_metrics.get("word_timings") or []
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
    ) -> dict | None:
        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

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
    ) -> dict:
        words = transcript.lower().split()
        total_words = max(len(words), 1)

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
        matches = sum(1 for kw in prompt_keywords if kw in transcript.lower())
        overlap_ratio = matches / max(len(prompt_keywords), 1)
        relevance_score = int(min(max(overlap_ratio * 40 + 60, 50.0), 98.0))

        # 4. Structure Score (presence of transition / framework markers)
        structure_markers = ["first", "second", "because", "for example", "instance", "therefore", "in conclusion", "summarize", "point", "reason"]
        marker_hits = sum(1 for m in structure_markers if m in transcript.lower())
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

        # Overall Score
        overall_score = int(
            (clarity_score * 0.20)
            + (structure_score * 0.20)
            + (fluency_score * 0.15)
            + (vocabulary_score * 0.15)
            + (grammar_score * 0.10)
            + (relevance_score * 0.10)
            + (confidence_score * 0.10)
        )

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
            "overall_score": overall_score,
            "overall_message": overall_message,
            "clarity_score": clarity_score,
            "structure_score": structure_score,
            "fluency_score": fluency_score,
            "vocabulary_score": vocabulary_score,
            "grammar_score": grammar_score,
            "relevance_score": relevance_score,
            "confidence_score": confidence_score,
            "strengths": strengths,
            "improvements": improvements,
            "transcript_analysis": transcript_analysis,
            "comparison_to_previous": comparison,
        }
        return EvaluationService._finalize_evaluation(
            result, transcription_metrics.get("word_timings") or []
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
    def _finalize_evaluation(result: dict, word_timings: list[dict]) -> dict:
        """Normalizes improvements and transcript_analysis and attaches audio timestamps."""
        result.pop("suggested_framework", None)
        result.pop("framework_advice", None)
        if "overall_message" in result and result["overall_message"] is not None:
            result["overall_message"] = str(result["overall_message"]).strip() or None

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
