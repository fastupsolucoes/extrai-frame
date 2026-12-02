use std::fs;
use std::path::{Path, PathBuf};
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum SessionError {
    #[error("SESSION_DIR_IO_ERROR:{0}")]
    Io(#[from] std::io::Error),
}

#[derive(Debug, Clone)]
pub struct SessionManager {
    session_id: String,
    root_dir: PathBuf,
    proxies_dir: PathBuf,
    frames_dir: PathBuf,
    thumbs_dir: PathBuf,
}

impl SessionManager {
    pub fn new() -> Result<Self, SessionError> {
        let session_id = Uuid::new_v4().to_string();
        let root_dir = std::env::temp_dir().join("extraiframe").join(&session_id);
        Self::at_root(session_id, root_dir)
    }

    pub fn at_root(session_id: String, root_dir: PathBuf) -> Result<Self, SessionError> {
        let proxies_dir = root_dir.join("proxies");
        let frames_dir = root_dir.join("frames");
        let thumbs_dir = root_dir.join("thumbs");

        fs::create_dir_all(&proxies_dir)?;
        fs::create_dir_all(&frames_dir)?;
        fs::create_dir_all(&thumbs_dir)?;

        Ok(Self {
            session_id,
            root_dir,
            proxies_dir,
            frames_dir,
            thumbs_dir,
        })
    }

    pub fn session_id(&self) -> &str {
        &self.session_id
    }

    pub fn root_dir(&self) -> &Path {
        &self.root_dir
    }

    pub fn proxies_dir(&self) -> &Path {
        &self.proxies_dir
    }

    pub fn frames_dir(&self) -> &Path {
        &self.frames_dir
    }

    pub fn thumbs_dir(&self) -> &Path {
        &self.thumbs_dir
    }

    pub fn cleanup(&self) {
        if self.root_dir.exists() {
            let _ = fs::remove_dir_all(&self.root_dir);
        }
    }
}

pub fn format_timestamp_for_filename(seconds: f64) -> String {
    let safe_seconds = if seconds.is_finite() && seconds > 0.0 {
        seconds
    } else {
        0.0
    };
    let total_millis = (safe_seconds * 1000.0).round() as u64;
    let hours = total_millis / 3_600_000;
    let minutes = (total_millis % 3_600_000) / 60_000;
    let secs = (total_millis % 60_000) / 1_000;
    let millis = total_millis % 1_000;
    format!("{hours:02}-{minutes:02}-{secs:02}-{millis:03}")
}

pub fn build_frame_file_name(sequence_number: u32, timestamp_seconds: f64) -> String {
    let ts = format_timestamp_for_filename(timestamp_seconds);
    format!("frame_{sequence_number:03}_{ts}.png")
}

pub fn build_thumb_file_name(sequence_number: u32, timestamp_seconds: f64) -> String {
    let ts = format_timestamp_for_filename(timestamp_seconds);
    format!("thumb_{sequence_number:03}_{ts}.jpg")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_timestamps_for_safe_filenames() {
        assert_eq!(format_timestamp_for_filename(0.0), "00-00-00-000");
        assert_eq!(format_timestamp_for_filename(5.25), "00-00-05-250");
        assert_eq!(format_timestamp_for_filename(3661.5), "01-01-01-500");
        assert_eq!(format_timestamp_for_filename(-3.0), "00-00-00-000");
    }

    #[test]
    fn creates_and_cleans_up_session_directories() {
        let session = SessionManager::new().expect("create session");
        assert!(session.proxies_dir().exists());
        assert!(session.frames_dir().exists());
        assert!(session.thumbs_dir().exists());
        let root = session.root_dir().to_path_buf();
        session.cleanup();
        assert!(!root.exists());
    }
}
