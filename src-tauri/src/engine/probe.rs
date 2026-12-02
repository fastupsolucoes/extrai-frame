use serde::Deserialize;
use std::fs;
use thiserror::Error;

use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::engine::playback::needs_playback_proxy;
use crate::security::path_guard::{extract_safe_file_name, validate_video_path};
use crate::types::{MediaToolsConfig, VideoMetadata};

#[derive(Debug, Error)]
pub enum ProbeError {
    #[error("INVALID_VIDEO_PATH:{0}")]
    InvalidPath(String),
    #[error("FFPROBE_UNAVAILABLE:{0}")]
    FfprobeUnavailable(String),
    #[error("FFPROBE_EXECUTION_FAILED:{0}")]
    ExecutionFailed(String),
    #[error("FFPROBE_PARSE_FAILED:{0}")]
    ParseFailed(String),
    #[error("NO_VIDEO_STREAM")]
    NoVideoStream,
}

#[derive(Debug, Deserialize)]
struct FfprobeOutput {
    streams: Option<Vec<FfprobeStream>>,
    format: Option<FfprobeFormat>,
}

#[derive(Debug, Deserialize)]
struct FfprobeStream {
    codec_type: Option<String>,
    codec_name: Option<String>,
    pix_fmt: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    avg_frame_rate: Option<String>,
    r_frame_rate: Option<String>,
}

#[derive(Debug, Deserialize)]
struct FfprobeFormat {
    duration: Option<String>,
    size: Option<String>,
    format_name: Option<String>,
}

pub fn parse_frame_rate(raw: Option<&str>) -> f64 {
    let Some(value) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return 0.0;
    };

    if let Some((num_s, den_s)) = value.split_once('/') {
        let num = num_s.parse::<f64>().unwrap_or(0.0);
        let den = den_s.parse::<f64>().unwrap_or(0.0);
        if den > 0.0 && num >= 0.0 {
            return (num / den * 1000.0).round() / 1000.0;
        }
        return 0.0;
    }

    value.parse::<f64>().unwrap_or(0.0)
}

pub fn parse_ffprobe_json(
    raw_json: &str,
    file_path: String,
    file_name: String,
    extension: String,
    fallback_size: u64,
) -> Result<VideoMetadata, ProbeError> {
    let parsed: FfprobeOutput =
        serde_json::from_str(raw_json).map_err(|e| ProbeError::ParseFailed(e.to_string()))?;

    let video_stream = parsed
        .streams
        .unwrap_or_default()
        .into_iter()
        .find(|s| s.codec_type.as_deref() == Some("video"))
        .ok_or(ProbeError::NoVideoStream)?;

    let format = parsed.format.unwrap_or(FfprobeFormat {
        duration: None,
        size: None,
        format_name: None,
    });

    let duration_seconds = format
        .duration
        .as_deref()
        .and_then(|d| d.parse::<f64>().ok())
        .filter(|d| d.is_finite() && *d >= 0.0)
        .unwrap_or(0.0);

    let file_size_bytes = format
        .size
        .as_deref()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(fallback_size);

    let avg_fps = parse_frame_rate(video_stream.avg_frame_rate.as_deref());
    let fps = if avg_fps > 0.0 {
        avg_fps
    } else {
        parse_frame_rate(video_stream.r_frame_rate.as_deref())
    };

    let codec = video_stream
        .codec_name
        .unwrap_or_else(|| "unknown".to_string());
    let pix_fmt = video_stream.pix_fmt;
    let needs_proxy = needs_playback_proxy(&extension, &codec, pix_fmt.as_deref());

    Ok(VideoMetadata {
        file_path,
        file_name,
        extension,
        file_size_bytes,
        duration_seconds,
        width: video_stream.width.unwrap_or(0),
        height: video_stream.height.unwrap_or(0),
        fps,
        codec,
        pix_fmt,
        format_name: format.format_name.unwrap_or_else(|| "unknown".to_string()),
        needs_proxy,
    })
}

pub fn probe_video(
    raw_file_path: &str,
    config: &MediaToolsConfig,
) -> Result<VideoMetadata, ProbeError> {
    let video_path =
        validate_video_path(raw_file_path).map_err(|e| ProbeError::InvalidPath(e.to_string()))?;
    let ffprobe = resolve_binary("ffprobe", config.ffprobe_path.as_deref())
        .map_err(ProbeError::FfprobeUnavailable)?;

    let fallback_size = fs::metadata(&video_path).map(|m| m.len()).unwrap_or(0);
    let file_name = extract_safe_file_name(&video_path);
    let extension = video_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();

    let output = create_secure_command(&ffprobe.path)
        .args([
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
        ])
        .arg(&video_path)
        .output()
        .map_err(|e| ProbeError::ExecutionFailed(e.to_string()))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(ProbeError::ExecutionFailed(stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    parse_ffprobe_json(
        &stdout,
        video_path.to_string_lossy().to_string(),
        file_name,
        extension,
        fallback_size,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_fractional_frame_rate() {
        assert_eq!(parse_frame_rate(Some("30000/1001")), 29.97);
        assert_eq!(parse_frame_rate(Some("60/1")), 60.0);
        assert_eq!(parse_frame_rate(Some("0/0")), 0.0);
    }

    #[test]
    fn parses_ffprobe_metadata_payload() {
        let json = r#"{
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "h264",
                    "pix_fmt": "yuv420p",
                    "width": 1920,
                    "height": 1080,
                    "avg_frame_rate": "60/1"
                }
            ],
            "format": {
                "duration": "42.500000",
                "size": "1234567",
                "format_name": "mov,mp4,m4a,3gp,3g2,mj2"
            }
        }"#;

        let meta = parse_ffprobe_json(
            json,
            "C:\\videos\\demo.mp4".to_string(),
            "demo.mp4".to_string(),
            "mp4".to_string(),
            0,
        )
        .expect("valid payload");

        assert_eq!(meta.file_name, "demo.mp4");
        assert_eq!(meta.extension, "mp4");
        assert_eq!(meta.width, 1920);
        assert_eq!(meta.height, 1080);
        assert_eq!(meta.fps, 60.0);
        assert_eq!(meta.codec, "h264");
        assert_eq!(meta.pix_fmt.as_deref(), Some("yuv420p"));
        assert!(!meta.needs_proxy);
        assert_eq!(meta.duration_seconds, 42.5);
        assert_eq!(meta.file_size_bytes, 1_234_567);
    }

    #[test]
    fn probes_real_generated_video_when_ffmpeg_and_ffprobe_are_available() {
        let config = MediaToolsConfig::default();
        let tools = crate::engine::ffmpeg::check_media_tools(&config);
        if !tools.ffmpeg.available || !tools.ffprobe.available {
            return;
        }

        let ffmpeg_path = tools.ffmpeg.path.expect("ffmpeg path");
        let temp_video = std::env::temp_dir().join("extraiframe_stage1_integration_test.mp4");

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
            .expect("spawn ffmpeg to generate synthetic test video");

        assert!(status.success(), "ffmpeg failed to generate test video");

        let probed = probe_video(temp_video.to_str().expect("utf8 temp video path"), &config)
            .expect("probe generated mp4 video");

        let _ = fs::remove_file(&temp_video);

        assert_eq!(probed.file_name, "extraiframe_stage1_integration_test.mp4");
        assert_eq!(probed.width, 640);
        assert_eq!(probed.height, 360);
        assert!((probed.fps - 30.0).abs() < 0.1);
        assert_eq!(probed.codec, "h264");
        assert!(!probed.needs_proxy);
        assert!(probed.duration_seconds >= 1.8);
        assert!(probed.file_size_bytes > 0);
    }
}
