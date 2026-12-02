use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use thiserror::Error;

use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::engine::probe::{probe_video, ProbeError};
use crate::types::{MediaToolsConfig, PlaybackSource};
use crate::workspace::session::SessionManager;

#[derive(Debug, Error)]
pub enum PlaybackError {
    #[error("PROBE_FAILED:{0}")]
    Probe(#[from] ProbeError),
    #[error("FFMPEG_UNAVAILABLE:{0}")]
    FfmpegUnavailable(String),
    #[error("PROXY_GENERATION_FAILED:{0}")]
    ProxyFailed(String),
}

pub fn needs_playback_proxy(extension: &str, codec: &str, pix_fmt: Option<&str>) -> bool {
    let ext = extension.trim().to_ascii_lowercase();
    let codec_lc = codec.trim().to_ascii_lowercase();
    let pix = pix_fmt.map(|p| p.trim().to_ascii_lowercase());

    let standard_8bit_pix = match pix.as_deref() {
        None | Some("") | Some("yuv420p") | Some("yuvj420p") | Some("nv12") => true,
        Some(_) => false,
    };

    match ext.as_str() {
        "mp4" => {
            let webview_codec = matches!(codec_lc.as_str(), "h264" | "avc1" | "vp9" | "av1");
            !(webview_codec && standard_8bit_pix)
        }
        "webm" => {
            let webview_codec = matches!(codec_lc.as_str(), "vp8" | "vp9" | "av1");
            !(webview_codec && standard_8bit_pix)
        }
        // AVI, MKV, MOV and uncommon codecs routinely fail seek or playback in WebView2.
        _ => true,
    }
}

fn proxy_cache_key(file_path: &str, file_size_bytes: u64) -> String {
    let mut hasher = DefaultHasher::new();
    file_path.hash(&mut hasher);
    file_size_bytes.hash(&mut hasher);
    format!("proxy_{:016x}.mp4", hasher.finish())
}

pub fn prepare_playback_source(
    raw_file_path: &str,
    session: &SessionManager,
    config: &MediaToolsConfig,
) -> Result<PlaybackSource, PlaybackError> {
    let metadata = probe_video(raw_file_path, config)?;

    if !metadata.needs_proxy {
        return Ok(PlaybackSource {
            original_path: metadata.file_path.clone(),
            playback_path: metadata.file_path,
            is_proxy: false,
        });
    }

    let proxy_name = proxy_cache_key(&metadata.file_path, metadata.file_size_bytes);
    let proxy_path = session.proxies_dir().join(proxy_name);

    if !proxy_path.exists() {
        let ffmpeg = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref())
            .map_err(PlaybackError::FfmpegUnavailable)?;

        let output = create_secure_command(&ffmpeg.path)
            .args([
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                &metadata.file_path,
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "22",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
            ])
            .arg(&proxy_path)
            .output()
            .map_err(|e| PlaybackError::ProxyFailed(e.to_string()))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(PlaybackError::ProxyFailed(stderr));
        }
    }

    Ok(PlaybackSource {
        original_path: metadata.file_path,
        playback_path: proxy_path.to_string_lossy().to_string(),
        is_proxy: true,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_webview_compatible_formats_without_proxy() {
        assert!(!needs_playback_proxy("mp4", "h264", Some("yuv420p")));
        assert!(!needs_playback_proxy("webm", "vp9", Some("yuv420p")));
        assert!(!needs_playback_proxy("MP4", "av1", None));
    }

    #[test]
    fn requires_proxy_for_incompatible_containers_codecs_or_pixel_formats() {
        assert!(needs_playback_proxy("mkv", "h264", Some("yuv420p")));
        assert!(needs_playback_proxy("avi", "mpeg4", Some("yuv420p")));
        assert!(needs_playback_proxy("mov", "prores", Some("yuv422p10le")));
        assert!(needs_playback_proxy("mp4", "hevc", Some("yuv420p")));
        assert!(needs_playback_proxy("mp4", "h264", Some("yuv444p")));
    }
}
