use std::path::{Path, PathBuf};
use thiserror::Error;

pub const SUPPORTED_VIDEO_EXTENSIONS: &[&str] = &["mp4", "mov", "mkv", "avi", "webm"];

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PathGuardError {
    #[error("EMPTY_PATH")]
    EmptyPath,
    #[error("FILE_NOT_FOUND")]
    FileNotFound,
    #[error("NOT_A_FILE")]
    NotAFile,
    #[error("UNSUPPORTED_EXTENSION")]
    UnsupportedExtension,
    #[error("INVALID_BINARY_PATH")]
    InvalidBinaryPath,
}

pub fn validate_video_path(raw_path: &str) -> Result<PathBuf, PathGuardError> {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return Err(PathGuardError::EmptyPath);
    }

    let path = PathBuf::from(trimmed);
    if !path.exists() {
        return Err(PathGuardError::FileNotFound);
    }

    if !path.is_file() {
        return Err(PathGuardError::NotAFile);
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .ok_or(PathGuardError::UnsupportedExtension)?;

    if !SUPPORTED_VIDEO_EXTENSIONS.contains(&ext.as_str()) {
        return Err(PathGuardError::UnsupportedExtension);
    }

    Ok(path)
}

pub fn validate_custom_binary_path(raw_path: &str) -> Result<PathBuf, PathGuardError> {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return Err(PathGuardError::EmptyPath);
    }

    let path = PathBuf::from(trimmed);
    if !path.exists() || !path.is_file() {
        return Err(PathGuardError::InvalidBinaryPath);
    }

    Ok(path)
}

pub fn extract_safe_file_name(path: &Path) -> String {
    path.file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("video")
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn rejects_empty_path() {
        assert_eq!(validate_video_path("   "), Err(PathGuardError::EmptyPath));
    }

    #[test]
    fn rejects_missing_file() {
        assert_eq!(
            validate_video_path("non_existent_video_file_12345.mp4"),
            Err(PathGuardError::FileNotFound)
        );
    }

    #[test]
    fn rejects_unsupported_extension() {
        let temp_file = std::env::temp_dir().join("extraiframe_test_invalid.txt");
        fs::write(&temp_file, b"test").expect("write temp file");
        let result = validate_video_path(temp_file.to_str().expect("utf8 path"));
        let _ = fs::remove_file(&temp_file);
        assert_eq!(result, Err(PathGuardError::UnsupportedExtension));
    }

    #[test]
    fn accepts_supported_video_extension() {
        let temp_file = std::env::temp_dir().join("extraiframe_test_valid.MP4");
        fs::write(&temp_file, b"placeholder").expect("write temp file");
        let result = validate_video_path(temp_file.to_str().expect("utf8 path"));
        let _ = fs::remove_file(&temp_file);
        assert!(result.is_ok());
    }
}
