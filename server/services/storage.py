import asyncio
import logging
import mimetypes
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path
import httpx
from core.config import settings

logger = logging.getLogger(__name__)

VIDEO_EXTENSIONS = {".mp4", ".mov", ".3gp", ".webm", ".mkv"}


def _get_ffmpeg_exe() -> str | None:
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which("ffmpeg")


def _extract_audio_from_video_bytes(file_content: bytes, src_ext: str, dest_m4a: Path) -> bytes | None:
    """Extract lightweight AAC/M4A audio track from an uploaded video clip."""
    ffmpeg_exe = _get_ffmpeg_exe()
    if not ffmpeg_exe:
        return None

    with tempfile.NamedTemporaryFile(suffix=src_ext, delete=False) as tmp:
        tmp.write(file_content)
        tmp_path = Path(tmp.name)

    try:
        cmd = [
            ffmpeg_exe,
            "-y",
            "-nostdin",
            "-i", str(tmp_path),
            "-vn",
            "-acodec", "aac",
            "-b:a", "96k",
            str(dest_m4a),
        ]
        subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        if dest_m4a.exists() and dest_m4a.stat().st_size > 0:
            return dest_m4a.read_bytes()
    except Exception as err:
        logger.warning("Failed to extract audio from %s upload: %s", src_ext, err)
        if dest_m4a.exists():
            dest_m4a.unlink(missing_ok=True)
    finally:
        tmp_path.unlink(missing_ok=True)

    return None


class StorageService:
    @staticmethod
    async def save_audio_file(file_content: bytes, filename: str) -> tuple[str, str]:
        """
        Saves uploaded audio file either to Supabase Storage or local disk.
        Returns: (accessible_audio_url_or_path, local_file_path_for_librosa)
        """
        extension = (Path(filename).suffix or ".m4a").lower()
        local_dir = settings.upload_path
        upload_bytes = file_content

        if extension in VIDEO_EXTENSIONS:
            extracted_name = f"{uuid.uuid4()}.m4a"
            extracted_path = local_dir / extracted_name
            extracted_bytes = await asyncio.to_thread(
                _extract_audio_from_video_bytes, file_content, extension, extracted_path
            )
            if extracted_bytes is not None:
                extension = ".m4a"
                unique_name = extracted_name
                local_path = extracted_path
                upload_bytes = extracted_bytes
            else:
                unique_name = f"{uuid.uuid4()}{extension}"
                local_path = local_dir / unique_name
                await asyncio.to_thread(local_path.write_bytes, file_content)
        else:
            unique_name = f"{uuid.uuid4()}{extension}"
            local_path = local_dir / unique_name
            # Always save a local copy for Librosa audio processing
            await asyncio.to_thread(local_path.write_bytes, file_content)

        # Upload to Supabase Storage if configured (using Secret Key for server-side authorization)
        api_key = settings.supabase_secret or settings.supabase_publishable
        if settings.SUPABASE_URL and api_key:
            content_type = mimetypes.guess_type(unique_name)[0] or ("audio/m4a" if extension == ".m4a" else "audio/wav")
            url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/{settings.SUPABASE_STORAGE_BUCKET}/{unique_name}"
            headers = {
                "Authorization": f"Bearer {api_key}",
                "apikey": api_key,
                "Content-Type": content_type,
                "x-upsert": "true",
            }
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.post(url, headers=headers, content=upload_bytes)
                    if resp.status_code in (200, 201):
                        public_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/public/{settings.SUPABASE_STORAGE_BUCKET}/{unique_name}"
                        return public_url, str(local_path)
                    logger.warning("Supabase storage upload returned status %d: %s", resp.status_code, resp.text)
            except Exception as e:
                logger.warning("Supabase upload failed, falling back to local: %s", e)

        # Local storage fallback URL
        public_url = f"/uploads/{unique_name}"
        return public_url, str(local_path)


storage_service = StorageService()
