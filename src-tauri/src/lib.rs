pub mod commands;
pub mod engine;
pub mod security;
pub mod types;
pub mod workspace;

use tauri::Manager;
use workspace::session::SessionManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let session = SessionManager::new().expect("failed to initialize ExtraiFrame temp session");
    let session_for_exit = session.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(session)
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
            commands::media::cleanup_session
        ])
        .build(tauri::generate_context!())
        .expect("error while building ExtraiFrame application")
        .run(move |_app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                session_for_exit.cleanup();
            }
        });
}
