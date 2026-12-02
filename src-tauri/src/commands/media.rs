use std::path::Path;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::engine::jobs::ExtractionJobRegistry;
use crate::engine::screen_capture::ScreenRecorderManager;
use crate::engine::{
    capture, context_export, conventional_export, extract, ffmpeg, mosaic, playback, probe,
    screen_capture,
};
use crate::types::{
    CaptureFrameRequest, CapturedFrame, ContextExportRequest, ContextExportResult,
    ConventionalExportRequest, ConventionalExportResult, DesktopPreviewSnapshot,
    ExtractionEstimate, ExtractionRequest, ExtractionResult, MediaToolsCheckResult,
    MediaToolsConfig, MosaicExportRequest, MosaicExportResult, PlaybackSource,
    ScreenCaptureSources, ScreenRecordingRequest, ScreenRecordingResult, ScreenRecordingStatus,
    VideoMetadata,
};
use crate::workspace::session::SessionManager;

pub const EXTRACTION_PROGRESS_EVENT: &str = "extraction://progress";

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
pub async fn estimate_extraction(
    request: ExtractionRequest,
    config: Option<MediaToolsConfig>,
) -> Result<ExtractionEstimate, String> {
    let resolved_config = config.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        extract::estimate_extraction_from_path(&request, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn extract_frames(
    app: AppHandle,
    session: State<'_, SessionManager>,
    registry: State<'_, ExtractionJobRegistry>,
    request: ExtractionRequest,
    config: Option<MediaToolsConfig>,
) -> Result<ExtractionResult, String> {
    let resolved_config = config.unwrap_or_default();
    let session_clone = session.inner().clone();
    let registry_clone = registry.inner().clone();
    let job_id = request.job_id.clone();
    let cancel_flag = registry_clone.register(&job_id);
    let app_for_events = app.clone();

    let join_result = tauri::async_runtime::spawn_blocking(move || {
        let outcome = extract::run_extraction(
            &request,
            &session_clone,
            &resolved_config,
            cancel_flag,
            move |progress| {
                let _ = app_for_events.emit(EXTRACTION_PROGRESS_EVENT, progress);
            },
        );
        registry_clone.unregister(&job_id);
        outcome
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?;

    match join_result {
        Ok(result) => {
            for frame in &result.frames {
                allow_file_in_asset_scope(&app, &frame.file_path);
                allow_file_in_asset_scope(&app, &frame.thumbnail_path);
            }
            Ok(result)
        }
        Err(extract::ExtractionError::Cancelled) => Ok(ExtractionResult {
            job_id: String::new(),
            video_id: String::new(),
            frames: Vec::new(),
            total_frames: 0,
            total_disk_bytes: 0,
            elapsed_ms: 0,
            cancelled: true,
            smart_stats: None,
        }),
        Err(err) => Err(err.to_string()),
    }
}

#[tauri::command]
pub fn cancel_extraction(registry: State<'_, ExtractionJobRegistry>, job_id: String) -> bool {
    registry.cancel(&job_id)
}

#[tauri::command]
pub async fn export_ai_context(
    request: ContextExportRequest,
    config: Option<MediaToolsConfig>,
) -> Result<ContextExportResult, String> {
    let resolved_config = config.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        context_export::export_ai_context(&request, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn export_mosaic(
    request: MosaicExportRequest,
    config: Option<MediaToolsConfig>,
) -> Result<MosaicExportResult, String> {
    let resolved_config = config.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || mosaic::export_mosaic(&request, &resolved_config))
        .await
        .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn export_conventional(
    request: ConventionalExportRequest,
    config: Option<MediaToolsConfig>,
) -> Result<ConventionalExportResult, String> {
    let resolved_config = config.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        conventional_export::export_conventional(&request, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_capture_sources() -> Result<ScreenCaptureSources, String> {
    tauri::async_runtime::spawn_blocking(screen_capture::list_capture_sources)
        .await
        .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))
}

#[tauri::command]
pub async fn capture_desktop_preview(
    app: AppHandle,
    session: State<'_, SessionManager>,
    config: Option<MediaToolsConfig>,
) -> Result<DesktopPreviewSnapshot, String> {
    let resolved_config = config.unwrap_or_default();
    let session_clone = session.inner().clone();
    let snapshot = tauri::async_runtime::spawn_blocking(move || {
        screen_capture::capture_desktop_preview(&session_clone, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())?;

    allow_file_in_asset_scope(&app, &snapshot.file_path);
    Ok(snapshot)
}

#[tauri::command]
pub async fn start_screen_recording(
    recorder: State<'_, ScreenRecorderManager>,
    session: State<'_, SessionManager>,
    request: ScreenRecordingRequest,
    config: Option<MediaToolsConfig>,
) -> Result<ScreenRecordingStatus, String> {
    let resolved_config = config.unwrap_or_default();
    let recorder_clone = recorder.inner().clone();
    let session_clone = session.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        recorder_clone.start(&request, &session_clone, &resolved_config)
    })
    .await
    .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pause_screen_recording(
    recorder: State<'_, ScreenRecorderManager>,
) -> Result<ScreenRecordingStatus, String> {
    let recorder_clone = recorder.inner().clone();
    tauri::async_runtime::spawn_blocking(move || recorder_clone.pause())
        .await
        .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn resume_screen_recording(
    recorder: State<'_, ScreenRecorderManager>,
) -> Result<ScreenRecordingStatus, String> {
    let recorder_clone = recorder.inner().clone();
    tauri::async_runtime::spawn_blocking(move || recorder_clone.resume())
        .await
        .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn stop_screen_recording(
    app: AppHandle,
    recorder: State<'_, ScreenRecorderManager>,
    session: State<'_, SessionManager>,
) -> Result<ScreenRecordingResult, String> {
    let recorder_clone = recorder.inner().clone();
    let session_clone = session.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || recorder_clone.stop(&session_clone))
        .await
        .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))?
        .map_err(|e| e.to_string())?;

    allow_file_in_asset_scope(&app, &result.file_path);
    Ok(result)
}

#[tauri::command]
pub async fn cancel_screen_recording(
    recorder: State<'_, ScreenRecorderManager>,
) -> Result<(), String> {
    let recorder_clone = recorder.inner().clone();
    tauri::async_runtime::spawn_blocking(move || recorder_clone.cancel())
        .await
        .map_err(|e| format!("TASK_JOIN_ERROR:{e}"))
}

#[tauri::command]
pub fn get_screen_recording_status(
    recorder: State<'_, ScreenRecorderManager>,
) -> ScreenRecordingStatus {
    recorder.status()
}

#[tauri::command]
pub fn cleanup_session(
    session: State<'_, SessionManager>,
    registry: State<'_, ExtractionJobRegistry>,
    recorder: State<'_, ScreenRecorderManager>,
) {
    recorder.cancel();
    registry.cancel_all();
    session.cleanup();
}
