use std::fs;
use thiserror::Error;
use uuid::Uuid;

use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::engine::probe::{probe_video, ProbeError};
use crate::types::{CaptureFrameRequest, CapturedFrame, FrameSource, MediaToolsConfig};
use crate::workspace::session::{build_frame_file_name, build_thumb_file_name, SessionManager};

#[derive(Debug, Error)]
pub enum CaptureError {
    #[error("PROBE_FAILED:{0}")]
    Probe(#[from] ProbeError),
    #[error("FFMPEG_UNAVAILABLE:{0}")]
    FfmpegUnavailable(String),
    #[error("CAPTURE_IO_ERROR:{0}")]
    Io(#[from] std::io::Error),
    #[error("CAPTURE_EXECUTION_FAILED:{0}")]
    ExecutionFailed(String),
}

pub fn capture_manual_frame(
    request: &CaptureFrameRequest,
    session: &SessionManager,
    config: &MediaToolsConfig,
) -> Result<CapturedFrame, CaptureError> {
    let metadata = probe_video(&request.file_path, config)?;
    let ffmpeg = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref())
        .map_err(CaptureError::FfmpegUnavailable)?;

    let safe_ts = if request.timestamp_seconds.is_finite() && request.timestamp_seconds > 0.0 {
        if metadata.duration_seconds > 0.0 {
            request
                .timestamp_seconds
                .min((metadata.duration_seconds - 0.001).max(0.0))
        } else {
            request.timestamp_seconds
        }
    } else {
        0.0
    };

    let frame_id = Uuid::new_v4().to_string();
    let short_id = &frame_id[..8];
    let display_file_name = build_frame_file_name(request.sequence_number, safe_ts);
    let stored_frame_name = format!("{short_id}_{display_file_name}");
    let stored_thumb_name = format!(
        "{short_id}_{}",
        build_thumb_file_name(request.sequence_number, safe_ts)
    );

    let frame_path = session.frames_dir().join(&stored_frame_name);
    let thumb_path = session.thumbs_dir().join(&stored_thumb_name);

    let ts_arg = format!("{safe_ts:.3}");

    let frame_output = create_secure_command(&ffmpeg.path)
        .args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            &ts_arg,
            "-i",
            &metadata.file_path,
            "-frames:v",
            "1",
        ])
        .arg(&frame_path)
        .output()
        .map_err(|e| CaptureError::ExecutionFailed(e.to_string()))?;

    if !frame_output.status.success() || !frame_path.exists() {
        let stderr = String::from_utf8_lossy(&frame_output.stderr)
            .trim()
            .to_string();
        return Err(CaptureError::ExecutionFailed(stderr));
    }

    // Generate a lightweight disk thumbnail for gallery/timeline previews.
    let thumb_output = create_secure_command(&ffmpeg.path)
        .args(["-hide_banner", "-loglevel", "error", "-y", "-i"])
        .arg(&frame_path)
        .args([
            "-vf",
            "scale='min(480,iw)':-2",
            "-c:v",
            "mjpeg",
            "-strict",
            "unofficial",
            "-q:v",
            "4",
        ])
        .arg(&thumb_path)
        .output()
        .map_err(|e| CaptureError::ExecutionFailed(e.to_string()))?;

    let final_thumb_path = if thumb_output.status.success() && thumb_path.exists() {
        thumb_path
    } else {
        // Fallback to the full frame path only if thumbnail scaling fails unexpectedly.
        frame_path.clone()
    };

    if fs::metadata(&frame_path)?.len() == 0 {
        return Err(CaptureError::ExecutionFailed(
            "EMPTY_FRAME_OUTPUT".to_string(),
        ));
    }

    Ok(CapturedFrame {
        id: frame_id,
        video_id: request.video_id.clone(),
        sequence_number: request.sequence_number,
        timestamp_seconds: (safe_ts * 1000.0).round() / 1000.0,
        file_name: display_file_name,
        file_path: frame_path.to_string_lossy().to_string(),
        thumbnail_path: final_thumb_path.to_string_lossy().to_string(),
        width: metadata.width,
        height: metadata.height,
        source: FrameSource::Manual,
        change_score: None,
        change_reason: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn captures_real_frame_and_thumbnail_from_generated_video() {
        let config = MediaToolsConfig::default();
        let tools = crate::engine::ffmpeg::check_media_tools(&config);
        if !tools.ffmpeg.available || !tools.ffprobe.available {
            return;
        }

        let ffmpeg_path = tools.ffmpeg.path.expect("ffmpeg path");
        let session = SessionManager::new().expect("create session");
        let temp_video = session.root_dir().join("stage2_capture_test.mp4");

        let status = create_secure_command(std::path::Path::new(&ffmpeg_path))
            .args([
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=duration=2:size=640x360:rate=30",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
            ])
            .arg(&temp_video)
            .status()
            .expect("generate test video");
        assert!(status.success());

        let request = CaptureFrameRequest {
            video_id: "vid-1".to_string(),
            file_path: temp_video.to_string_lossy().to_string(),
            timestamp_seconds: 1.25,
            sequence_number: 1,
        };

        let captured =
            capture_manual_frame(&request, &session, &config).expect("capture manual frame");

        assert_eq!(captured.video_id, "vid-1");
        assert_eq!(captured.sequence_number, 1);
        assert_eq!(captured.width, 640);
        assert_eq!(captured.height, 360);
        assert_eq!(captured.source, FrameSource::Manual);
        assert!(std::path::Path::new(&captured.file_path).exists());
        assert!(std::path::Path::new(&captured.thumbnail_path).exists());
        assert!(fs::metadata(&captured.file_path).expect("frame meta").len() > 0);
        assert!(
            fs::metadata(&captured.thumbnail_path)
                .expect("thumb meta")
                .len()
                > 0
        );

        session.cleanup();
    }
}
