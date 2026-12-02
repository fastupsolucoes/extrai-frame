use std::path::Path;
use tauri::{AppHandle, Manager, State};

use crate::engine::{capture, ffmpeg, playback, probe};
use crate::types::{
    CaptureFrameRequest, CapturedFrame, MediaToolsCheckResult, MediaToolsConfig, PlaybackSource,
    VideoMetadata,
};
use crate::workspace::session::SessionManager;

fn allow_file_in_asset_scope(app: &AppHandle, path_str: &str) {
    let scope = app.asset_protocol_scope();
    let _ = scope.allow_file(Path::new(path_str));
}

#[tauri::command]
pub fn check_media_tools(config: Option<MediaToolsConfig>) -> MediaToolsCheckResult {
    let resolved_config = config.unwrap_or_default();
    ffmpeg::check_media_tools(&resolved_config)
}

#[tauri::command]
pub async fn probe_video(
    app: AppHandle,
    file_path: String,
    config: Option<MediaToolsConfig>,
) -> Result<VideoMetadata, String> {
    let resolved_config = config.unwrap_or_default();
    let result = tauri::async_runtime::spawn_blocking(move || {
        probe::probe_video(&file_path, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())?;

    allow_file_in_asset_scope(&app, &result.file_path);
    Ok(result)
}

#[tauri::command]
pub async fn prepare_playback_source(
    app: AppHandle,
    session: State<'_, SessionManager>,
    file_path: String,
    config: Option<MediaToolsConfig>,
) -> Result<PlaybackSource, String> {
    let resolved_config = config.unwrap_or_default();
    let session_clone = session.inner().clone();

    let source = tauri::async_runtime::spawn_blocking(move || {
        playback::prepare_playback_source(&file_path, &session_clone, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())?;

    allow_file_in_asset_scope(&app, &source.playback_path);
    Ok(source)
}

#[tauri::command]
pub async fn capture_manual_frame(
    app: AppHandle,
    session: State<'_, SessionManager>,
    request: CaptureFrameRequest,
    config: Option<MediaToolsConfig>,
) -> Result<CapturedFrame, String> {
    let resolved_config = config.unwrap_or_default();
    let session_clone = session.inner().clone();

    let frame = tauri::async_runtime::spawn_blocking(move || {
        capture::capture_manual_frame(&request, &session_clone, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())?;

    allow_file_in_asset_scope(&app, &frame.file_path);
    allow_file_in_asset_scope(&app, &frame.thumbnail_path);
    Ok(frame)
}

#[tauri::command]
pub fn cleanup_session(session: State<'_, SessionManager>) {
    session.cleanup();
}
