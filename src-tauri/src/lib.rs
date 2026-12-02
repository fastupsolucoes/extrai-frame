pub mod commands;
pub mod engine;
pub mod security;
pub mod types;
pub mod workspace;

use engine::jobs::ExtractionJobRegistry;
use engine::screen_capture::ScreenRecorderManager;
use tauri::Manager;
use workspace::session::SessionManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let session = SessionManager::new().expect("failed to initialize ExtraiFrame temp session");
    let session_for_exit = session.clone();
    let job_registry = ExtractionJobRegistry::default();
    let registry_for_exit = job_registry.clone();
    let recorder_manager = ScreenRecorderManager::default();
    let recorder_for_exit = recorder_manager.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(session)
        .manage(job_registry)
        .manage(recorder_manager)
        .setup(|app| {
            let managed = app.state::<SessionManager>();
            let _ = app
                .asset_protocol_scope()
                .allow_directory(managed.root_dir(), true);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::media::check_media_tools,
            commands::media::probe_video,
            commands::media::prepare_playback_source,
            commands::media::capture_manual_frame,
            commands::media::estimate_extraction,
            commands::media::extract_frames,
            commands::media::cancel_extraction,
            commands::media::export_ai_context,
            commands::media::export_mosaic,
            commands::media::export_conventional,
            commands::media::list_capture_sources,
            commands::media::capture_desktop_preview,
            commands::media::start_screen_recording,
            commands::media::pause_screen_recording,
            commands::media::resume_screen_recording,
            commands::media::stop_screen_recording,
            commands::media::cancel_screen_recording,
            commands::media::get_screen_recording_status,
            commands::media::cleanup_session
        ])
        .build(tauri::generate_context!())
        .expect("error while building ExtraiFrame application")
        .run(move |_app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                recorder_for_exit.cancel();
                registry_for_exit.cancel_all();
                session_for_exit.cleanup();
            }
        });
}
