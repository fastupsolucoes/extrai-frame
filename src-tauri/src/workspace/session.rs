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
    jobs_dir: PathBuf,
    recordings_dir: PathBuf,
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
        let jobs_dir = root_dir.join("jobs");
        let recordings_dir = root_dir.join("recordings");

        fs::create_dir_all(&proxies_dir)?;
        fs::create_dir_all(&frames_dir)?;
        fs::create_dir_all(&thumbs_dir)?;
        fs::create_dir_all(&jobs_dir)?;
        fs::create_dir_all(&recordings_dir)?;

        Ok(Self {
            session_id,
            root_dir,
            proxies_dir,
            frames_dir,
            thumbs_dir,
            jobs_dir,
            recordings_dir,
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

    pub fn jobs_dir(&self) -> &Path {
        &self.jobs_dir
    }

    pub fn recordings_dir(&self) -> &Path {
        &self.recordings_dir
    }

    pub fn create_job_dirs(
        &self,
        job_id: &str,
    ) -> Result<(PathBuf, PathBuf, PathBuf), SessionError> {
        let safe_job: String = job_id
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .take(48)
            .collect();
        let dir_name = if safe_job.is_empty() {
            Uuid::new_v4().to_string()
        } else {
            safe_job
        };

        let job_root = self.jobs_dir.join(dir_name);
        let job_frames = job_root.join("frames");
        let job_thumbs = job_root.join("thumbs");
        fs::create_dir_all(&job_frames)?;
        fs::create_dir_all(&job_thumbs)?;
        Ok((job_root, job_frames, job_thumbs))
    }

    pub fn cleanup_path(path: &Path) {
        if path.exists() {
            let _ = fs::remove_dir_all(path);
        }
    }

    pub fn cleanup(&self) {
        Self::cleanup_path(&self.root_dir);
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
    build_frame_file_name_with_ext(sequence_number, timestamp_seconds, "png")
}

pub fn build_frame_file_name_with_ext(
    sequence_number: u32,
    timestamp_seconds: f64,
    extension: &str,
) -> String {
    let ts = format_timestamp_for_filename(timestamp_seconds);
    format!("frame_{sequence_number:04}_{ts}.{extension}")
}

pub fn build_thumb_file_name(sequence_number: u32, timestamp_seconds: f64) -> String {
    let ts = format_timestamp_for_filename(timestamp_seconds);
    format!("thumb_{sequence_number:04}_{ts}.jpg")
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
    fn creates_and_cleans_up_session_and_job_directories() {
        let session = SessionManager::new().expect("create session");
        assert!(session.proxies_dir().exists());
        assert!(session.frames_dir().exists());
        assert!(session.thumbs_dir().exists());
        assert!(session.jobs_dir().exists());

        let (job_root, job_frames, job_thumbs) = session
            .create_job_dirs("job-test_123")
            .expect("create job dirs");
        assert!(job_frames.exists());
        assert!(job_thumbs.exists());

        SessionManager::cleanup_path(&job_root);
        assert!(!job_root.exists());

        let root = session.root_dir().to_path_buf();
        session.cleanup();
        assert!(!root.exists());
    }
}
