pub mod commands;
pub mod engine;
pub mod security;
pub mod types;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::media::check_media_tools,
            commands::media::probe_video
        ])
        .run(tauri::generate_context!())
        .expect("error while running ExtraiFrame application");
}
