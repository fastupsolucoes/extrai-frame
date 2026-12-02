use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

use crate::security::path_guard::validate_custom_binary_path;
use crate::types::{BinarySource, BinaryStatus, MediaToolsCheckResult, MediaToolsConfig};

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone)]
pub struct ResolvedBinary {
    pub path: PathBuf,
    pub source: BinarySource,
}

fn binary_file_name(base: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("{base}.exe")
    } else {
        base.to_string()
    }
}

pub fn create_secure_command(binary: &Path) -> Command {
    let mut cmd = Command::new(binary);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn find_bundled_binary_in(exe_dir: &Path, base_name: &str) -> Option<PathBuf> {
    let file_name = binary_file_name(base_name);

    let candidates = [
        exe_dir.join("binaries").join(&file_name),
        exe_dir.join("resources").join("binaries").join(&file_name),
        exe_dir.join(&file_name),
        PathBuf::from("binaries").join(&file_name),
        PathBuf::from("src-tauri").join("binaries").join(&file_name),
    ];

    candidates.into_iter().find(|p| p.exists() && p.is_file())
}

fn find_bundled_binary(base_name: &str) -> Option<PathBuf> {
    let exe_dir = std::env::current_exe().ok()?.parent()?.to_path_buf();
    find_bundled_binary_in(&exe_dir, base_name)
}

pub fn resolve_binary(
    base_name: &str,
    custom_path: Option<&str>,
) -> Result<ResolvedBinary, String> {
    if let Some(raw_custom) = custom_path.map(str::trim).filter(|s| !s.is_empty()) {
        let validated = validate_custom_binary_path(raw_custom).map_err(|e| e.to_string())?;
        return Ok(ResolvedBinary {
            path: validated,
            source: BinarySource::Custom,
        });
    }

    if let Some(bundled) = find_bundled_binary(base_name) {
        return Ok(ResolvedBinary {
            path: bundled,
            source: BinarySource::Bundled,
        });
    }

    if let Ok(found) = which::which(binary_file_name(base_name)) {
        return Ok(ResolvedBinary {
            path: found,
            source: BinarySource::Path,
        });
    }

    Err(format!("BINARY_NOT_FOUND:{base_name}"))
}

fn inspect_binary(base_name: &str, custom_path: Option<&str>) -> BinaryStatus {
    let resolved = match resolve_binary(base_name, custom_path) {
        Ok(res) => res,
        Err(err) => {
            return BinaryStatus {
                available: false,
                source: BinarySource::None,
                path: None,
                version: None,
                error: Some(err),
            };
        }
    };

    let output = create_secure_command(&resolved.path)
        .arg("-version")
        .output();

    match output {
        Ok(out) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let version_line = parse_version_line(&stdout);
            BinaryStatus {
                available: true,
                source: resolved.source,
                path: Some(resolved.path.to_string_lossy().to_string()),
                version: version_line,
                error: None,
            }
        }
        Ok(out) => BinaryStatus {
            available: false,
            source: resolved.source,
            path: Some(resolved.path.to_string_lossy().to_string()),
            version: None,
            error: Some(format!(
                "BINARY_EXECUTION_FAILED:exit_code={:?}",
                out.status.code()
            )),
        },
        Err(err) => BinaryStatus {
            available: false,
            source: resolved.source,
            path: Some(resolved.path.to_string_lossy().to_string()),
            version: None,
            error: Some(format!("BINARY_SPAWN_ERROR:{err}")),
        },
    }
}

pub fn parse_version_line(stdout: &str) -> Option<String> {
    stdout
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(|line| {
            line.split("Copyright")
                .next()
                .unwrap_or(line)
                .trim()
                .to_string()
        })
}

pub fn check_media_tools(config: &MediaToolsConfig) -> MediaToolsCheckResult {
    let ffmpeg = inspect_binary("ffmpeg", config.ffmpeg_path.as_deref());
    let ffprobe = inspect_binary("ffprobe", config.ffprobe_path.as_deref());

    MediaToolsCheckResult { ffmpeg, ffprobe }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_standard_ffmpeg_version_header() {
        let sample = "ffmpeg version 7.1-essentials_build Copyright (c) 2000-2024 the FFmpeg developers\nbuilt with gcc";
        assert_eq!(
            parse_version_line(sample),
            Some("ffmpeg version 7.1-essentials_build".to_string())
        );
    }

    #[test]
    fn returns_error_for_invalid_custom_binary() {
        let status = inspect_binary("ffmpeg", Some("Z:/definitely/missing/ffmpeg.exe"));
        assert!(!status.available);
        assert_eq!(status.source, BinarySource::None);
        assert_eq!(status.error.as_deref(), Some("INVALID_BINARY_PATH"));
    }

    #[test]
    fn prioritizes_bundled_binary_inside_install_dir() {
        let root = std::env::temp_dir()
            .join("extraiframe_bundled_priority_test")
            .join(uuid::Uuid::new_v4().to_string());
        let bin_dir = root.join("binaries");
        std::fs::create_dir_all(&bin_dir).expect("create binaries dir");

        let fake_ffmpeg = bin_dir.join(binary_file_name("ffmpeg"));
        std::fs::write(&fake_ffmpeg, b"stub").expect("write stub");

        let found = find_bundled_binary_in(&root, "ffmpeg").expect("must locate bundled ffmpeg");
        assert_eq!(found, fake_ffmpeg);

        let _ = std::fs::remove_dir_all(&root);
    }
}
