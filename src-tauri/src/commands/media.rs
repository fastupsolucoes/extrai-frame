use crate::engine::{ffmpeg, probe};
use crate::types::{MediaToolsCheckResult, MediaToolsConfig, VideoMetadata};

#[tauri::command]
pub fn check_media_tools(config: Option<MediaToolsConfig>) -> MediaToolsCheckResult {
    let resolved_config = config.unwrap_or_default();
    ffmpeg::check_media_tools(&resolved_config)
}

#[tauri::command]
pub fn probe_video(
    file_path: String,
    config: Option<MediaToolsConfig>,
) -> Result<VideoMetadata, String> {
    let resolved_config = config.unwrap_or_default();
    probe::probe_video(&file_path, &resolved_config).map_err(|e| e.to_string())
}
