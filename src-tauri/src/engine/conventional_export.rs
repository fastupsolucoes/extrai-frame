use image::imageops::FilterType;
use image::GenericImageView;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use thiserror::Error;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::engine::context_export::sanitize_folder_slug;
use crate::engine::extract::compute_output_dimensions;
use crate::engine::mosaic::{encode_rgb_image, MosaicExportError};
use crate::engine::pdf_export::{build_pdf_document, PdfExportError};
use crate::types::{
    ContextFrameInput, ConventionalExportKind, ConventionalExportRequest, ConventionalExportResult,
    FrameSource, MediaToolsConfig, OutputImageFormat, ResolutionPreset,
};

#[derive(Debug, Error)]
pub enum ConventionalExportError {
    #[error("INVALID_DESTINATION:{0}")]
    InvalidDestination(String),
    #[error("NO_FRAMES_SELECTED")]
    NoFramesSelected,
    #[error("TARGET_ALREADY_EXISTS:{0}")]
    TargetAlreadyExists(String),
    #[error("SOURCE_FRAME_MISSING:{0}")]
    SourceFrameMissing(String),
    #[error("IMAGE_DECODE_FAILED:{0}")]
    ImageDecodeFailed(String),
    #[error("IMAGE_ENCODE_FAILED:{0}")]
    ImageEncodeFailed(String),
    #[error("IO_ERROR:{0}")]
    Io(#[from] std::io::Error),
    #[error("ZIP_ERROR:{0}")]
    Zip(#[from] zip::result::ZipError),
}

impl From<MosaicExportError> for ConventionalExportError {
    fn from(value: MosaicExportError) -> Self {
        match value {
            MosaicExportError::NoFramesSelected => Self::NoFramesSelected,
            MosaicExportError::SourceFrameMissing(s) => Self::SourceFrameMissing(s),
            MosaicExportError::ImageDecodeFailed(s) => Self::ImageDecodeFailed(s),
            MosaicExportError::ImageEncodeFailed(s) => Self::ImageEncodeFailed(s),
            MosaicExportError::InvalidDestination(s) => Self::InvalidDestination(s),
            MosaicExportError::TargetAlreadyExists(s) => Self::TargetAlreadyExists(s),
            MosaicExportError::Io(e) => Self::Io(e),
            MosaicExportError::Zip(e) => Self::Zip(e),
        }
    }
}

impl From<PdfExportError> for ConventionalExportError {
    fn from(value: PdfExportError) -> Self {
        match value {
            PdfExportError::NoFramesSelected => Self::NoFramesSelected,
            PdfExportError::SourceFrameMissing(s) => Self::SourceFrameMissing(s),
            PdfExportError::ImageDecodeFailed(s) => Self::ImageDecodeFailed(s),
            PdfExportError::ImageEncodeFailed(s) => Self::ImageEncodeFailed(s),
        }
    }
}

const WINDOWS_RESERVED: &[&str] = &[
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
    "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

fn sanitize_token(raw: &str, fallback: &str) -> String {
    let mut out = String::new();
    let mut last_sep = false;

    for raw_ch in raw.trim().chars() {
        for ch in raw_ch.to_lowercase() {
            let mapped = match ch {
                'a'..='z' | '0'..='9' => Some(ch),
                'á' | 'à' | 'â' | 'ã' | 'ä' => Some('a'),
                'é' | 'è' | 'ê' | 'ë' => Some('e'),
                'í' | 'ì' | 'î' | 'ï' => Some('i'),
                'ó' | 'ò' | 'ô' | 'õ' | 'ö' => Some('o'),
                'ú' | 'ù' | 'û' | 'ü' => Some('u'),
                'ç' => Some('c'),
                'ñ' => Some('n'),
                ' ' | '-' | '_' | '.' | '/' | '\\' => Some('_'),
                _ => None,
            };
            if let Some(c) = mapped {
                if c == '_' {
                    if !out.is_empty() && !last_sep {
                        out.push('_');
                        last_sep = true;
                    }
                } else {
                    out.push(c);
                    last_sep = false;
                }
            }
            if out.len() >= 40 {
                break;
            }
        }
        if out.len() >= 40 {
            break;
        }
    }

    let trimmed = out.trim_matches('_').to_string();
    if trimmed.is_empty() || WINDOWS_RESERVED.contains(&trimmed.as_str()) {
        fallback.to_string()
    } else {
        trimmed
    }
}

fn format_ts_slug(seconds: f64) -> String {
    let safe = if seconds.is_finite() && seconds > 0.0 {
        seconds
    } else {
        0.0
    };
    let total = safe.round() as u64;
    let h = total / 3600;
    let m = (total % 3600) / 60;
    let s = total % 60;
    format!("{h:02}-{m:02}-{s:02}")
}

fn source_slug(source: &FrameSource) -> &'static str {
    match source {
        FrameSource::Manual => "manual",
        FrameSource::Full => "full",
        FrameSource::Interval => "interval",
        FrameSource::Count => "count",
        FrameSource::Range => "range",
        FrameSource::Smart => "smart",
    }
}

/// Formats a sanitized, unique filename from a user naming pattern supporting
/// `{prefix}`, `{video}`, `{index}`, `{timestamp}`, and `{source}`.
#[allow(clippy::too_many_arguments)]
pub fn format_custom_frame_name(
    pattern: &str,
    prefix: &str,
    video_file_name: &str,
    index_one_based: usize,
    timestamp_seconds: f64,
    source: &FrameSource,
    ext: &str,
    used_names: &mut HashSet<String>,
) -> String {
    let safe_prefix = sanitize_token(prefix, "frame");
    let video_stem = Path::new(video_file_name)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "video".to_string());
    let safe_video = sanitize_token(&video_stem, "video");
    let idx_str = format!("{index_one_based:03}");
    let ts_str = format_ts_slug(timestamp_seconds);
    let src_str = source_slug(source);

    let tpl = if pattern.trim().is_empty() {
        "{prefix}_{index}_{timestamp}"
    } else {
        pattern.trim()
    };

    let expanded = tpl
        .replace("{prefix}", &safe_prefix)
        .replace("{video}", &safe_video)
        .replace("{index}", &idx_str)
        .replace("{timestamp}", &ts_str)
        .replace("{source}", src_str);

    // Allow letters, digits, hyphen, underscore only
    let mut cleaned = String::new();
    for raw_ch in expanded.chars() {
        for ch in raw_ch.to_lowercase() {
            match ch {
                'a'..='z' | '0'..='9' | '-' | '_' => cleaned.push(ch),
                'á' | 'à' | 'â' | 'ã' | 'ä' => cleaned.push('a'),
                'é' | 'è' | 'ê' | 'ë' => cleaned.push('e'),
                'í' | 'ì' | 'î' | 'ï' => cleaned.push('i'),
                'ó' | 'ò' | 'ô' | 'õ' | 'ö' => cleaned.push('o'),
                'ú' | 'ù' | 'û' | 'ü' => cleaned.push('u'),
                'ç' => cleaned.push('c'),
                ' ' | '.' | '/' | '\\' => cleaned.push('_'),
                _ => {}
            }
            if cleaned.len() >= 80 {
                break;
            }
        }
    }

    let mut base = cleaned.trim_matches(|c| c == '_' || c == '-').to_string();
    if base.is_empty() || WINDOWS_RESERVED.contains(&base.as_str()) {
        base = format!("frame_{idx_str}_{ts_str}");
    }

    let mut candidate = format!("{base}.{ext}");
    if !used_names.insert(candidate.clone()) {
        let mut suffix = 2usize;
        loop {
            let alt = format!("{base}_{suffix:02}.{ext}");
            if used_names.insert(alt.clone()) {
                candidate = alt;
                break;
            }
            suffix += 1;
        }
    }
    candidate
}

fn transcode_frame_bytes(
    frame: &ContextFrameInput,
    resolution: ResolutionPreset,
    output_format: OutputImageFormat,
    quality: u8,
    config: &MediaToolsConfig,
) -> Result<Vec<u8>, ConventionalExportError> {
    let src_path = Path::new(&frame.file_path);
    if !src_path.is_file() {
        return Err(ConventionalExportError::SourceFrameMissing(
            frame.file_path.clone(),
        ));
    }

    let src_ext = src_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let target_ext = output_format.extension();

    // Fast path: identical format and original resolution -> raw copy without re-encoding
    if resolution == ResolutionPreset::Original && src_ext == target_ext {
        return Ok(fs::read(src_path)?);
    }

    let decoded = image::open(src_path).map_err(|e| {
        ConventionalExportError::ImageDecodeFailed(format!("{}: {e}", frame.file_path))
    })?;
    let (src_w, src_h) = decoded.dimensions();
    let (target_w, target_h) = compute_output_dimensions(src_w, src_h, resolution);
    let rgb = if target_w != src_w || target_h != src_h {
        decoded
            .resize_exact(target_w, target_h, FilterType::Triangle)
            .to_rgb8()
    } else {
        decoded.to_rgb8()
    };

    Ok(encode_rgb_image(&rgb, output_format, quality, config)?)
}

pub fn export_conventional(
    req: &ConventionalExportRequest,
    config: &MediaToolsConfig,
) -> Result<ConventionalExportResult, ConventionalExportError> {
    if req.frames.is_empty() {
        return Err(ConventionalExportError::NoFramesSelected);
    }
    let dest_trimmed = req.destination_path.trim();
    if dest_trimmed.is_empty() {
        return Err(ConventionalExportError::InvalidDestination(
            "empty destination path".to_string(),
        ));
    }

    match req.kind {
        ConventionalExportKind::PdfDocument => {
            let mut dest = PathBuf::from(dest_trimmed);
            if dest.extension().is_none() {
                dest.set_extension("pdf");
            }
            if dest.exists() && !req.overwrite {
                return Err(ConventionalExportError::TargetAlreadyExists(
                    dest.to_string_lossy().to_string(),
                ));
            }
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent)?;
            }

            let pdf_bytes = build_pdf_document(
                &req.title,
                &req.language,
                &req.video,
                &req.frames,
                req.resolution,
                req.quality,
                req.pdf_layout,
            )?;
            fs::write(&dest, &pdf_bytes)?;

            let name = dest
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "frames.pdf".to_string());

            Ok(ConventionalExportResult {
                output_path: dest.to_string_lossy().to_string(),
                kind: req.kind,
                exported_frames: req.frames.len() as u32,
                total_bytes: pdf_bytes.len() as u64,
                files_written: vec![name],
            })
        }
        ConventionalExportKind::ImagesFolder => {
            let parent = PathBuf::from(dest_trimmed);
            if !parent.exists() || !parent.is_dir() {
                return Err(ConventionalExportError::InvalidDestination(
                    "destination must be an existing directory".to_string(),
                ));
            }
            let slug = sanitize_folder_slug(&req.title).replace("contexto-", "frames-");
            let target_dir = parent.join(slug);
            if target_dir.exists() && !req.overwrite {
                return Err(ConventionalExportError::TargetAlreadyExists(
                    target_dir.to_string_lossy().to_string(),
                ));
            }
            fs::create_dir_all(&target_dir)?;

            let ext = req.output_format.extension();
            let mut used = HashSet::new();
            let mut files_written = Vec::with_capacity(req.frames.len());
            let mut total_bytes = 0u64;

            for (idx, frame) in req.frames.iter().enumerate() {
                let file_name = format_custom_frame_name(
                    &req.naming_pattern,
                    &req.prefix,
                    &req.video.file_name,
                    idx + 1,
                    frame.timestamp_seconds,
                    &frame.source,
                    ext,
                    &mut used,
                );
                let bytes = transcode_frame_bytes(
                    frame,
                    req.resolution,
                    req.output_format,
                    req.quality,
                    config,
                )?;
                fs::write(target_dir.join(&file_name), &bytes)?;
                total_bytes += bytes.len() as u64;
                files_written.push(file_name);
            }

            Ok(ConventionalExportResult {
                output_path: target_dir.to_string_lossy().to_string(),
                kind: req.kind,
                exported_frames: req.frames.len() as u32,
                total_bytes,
                files_written,
            })
        }
        ConventionalExportKind::ImagesZip => {
            let mut dest = PathBuf::from(dest_trimmed);
            if dest.extension().is_none() {
                dest.set_extension("zip");
            }
            if dest.exists() && !req.overwrite {
                return Err(ConventionalExportError::TargetAlreadyExists(
                    dest.to_string_lossy().to_string(),
                ));
            }
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent)?;
            }

            let file = File::create(&dest)?;
            let mut zip = ZipWriter::new(file);
            let options = SimpleFileOptions::default()
                .compression_method(CompressionMethod::Stored)
                .unix_permissions(0o644);

            let ext = req.output_format.extension();
            let mut used = HashSet::new();
            let mut files_written = Vec::with_capacity(req.frames.len());

            for (idx, frame) in req.frames.iter().enumerate() {
                let file_name = format_custom_frame_name(
                    &req.naming_pattern,
                    &req.prefix,
                    &req.video.file_name,
                    idx + 1,
                    frame.timestamp_seconds,
                    &frame.source,
                    ext,
                    &mut used,
                );
                let bytes = transcode_frame_bytes(
                    frame,
                    req.resolution,
                    req.output_format,
                    req.quality,
                    config,
                )?;
                zip.start_file(&file_name, options)?;
                zip.write_all(&bytes)?;
                files_written.push(file_name);
            }
            zip.finish()?;

            let total_bytes = fs::metadata(&dest)?.len();
            Ok(ConventionalExportResult {
                output_path: dest.to_string_lossy().to_string(),
                kind: req.kind,
                exported_frames: req.frames.len() as u32,
                total_bytes,
                files_written,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{ContextVideoSummary, PdfLayoutMode};
    use image::{Rgb, RgbImage};

    #[test]
    fn formats_custom_names_safely_and_guarantees_uniqueness() {
        let mut used = HashSet::new();
        let n1 = format_custom_frame_name(
            "{prefix}_{video}_{index}_{timestamp}",
            "Tela Checkout!",
            "Gravacao_Erro.mp4",
            1,
            12.0,
            &FrameSource::Smart,
            "jpg",
            &mut used,
        );
        assert_eq!(n1, "tela_checkout_gravacao_erro_001_00-00-12.jpg");

        // Pattern without {index} must still generate unique filenames
        let mut used2 = HashSet::new();
        let a = format_custom_frame_name(
            "{prefix}",
            "../../CON",
            "v.mp4",
            1,
            0.0,
            &FrameSource::Manual,
            "png",
            &mut used2,
        );
        let b = format_custom_frame_name(
            "{prefix}",
            "../../CON",
            "v.mp4",
            2,
            1.0,
            &FrameSource::Manual,
            "png",
            &mut used2,
        );
        assert_ne!(a, b);
        assert!(!a.contains(".."));
    }

    #[test]
    fn exports_folder_zip_and_pdf_with_resizing_and_overwrite_guard() {
        let root = std::env::temp_dir()
            .join("extraiframe_conv_export_test")
            .join(uuid::Uuid::new_v4().to_string());
        fs::create_dir_all(&root).expect("create root");

        let src = root.join("src.png");
        RgbImage::from_pixel(1280, 720, Rgb([30, 60, 90]))
            .save(&src)
            .expect("save png");

        let base_req = ConventionalExportRequest {
            kind: ConventionalExportKind::ImagesFolder,
            destination_path: root.to_string_lossy().to_string(),
            overwrite: false,
            language: "pt-BR".to_string(),
            title: "Exportacao Teste".to_string(),
            naming_pattern: "{prefix}_{index}_{timestamp}".to_string(),
            prefix: "tela".to_string(),
            resolution: ResolutionPreset::P480,
            output_format: OutputImageFormat::Jpg,
            quality: 85,
            pdf_layout: PdfLayoutMode::TwoPerPagePortrait,
            video: ContextVideoSummary {
                file_name: "teste.mp4".to_string(),
                extension: "mp4".to_string(),
                file_size_bytes: 1_000_000,
                duration_seconds: 10.0,
                width: 1280,
                height: 720,
                fps: 30.0,
                codec: "h264".to_string(),
                format_name: "mp4".to_string(),
            },
            frames: vec![ContextFrameInput {
                file_path: src.to_string_lossy().to_string(),
                timestamp_seconds: 3.0,
                width: 1280,
                height: 720,
                source: FrameSource::Smart,
                important: true,
                description: "Tela principal".to_string(),
                notes: String::new(),
                change_reason: None,
            }],
        };

        // 1. Folder export with downscale to 480p JPG
        let folder_res =
            export_conventional(&base_req, &MediaToolsConfig::default()).expect("folder export");
        assert_eq!(folder_res.files_written, vec!["tela_001_00-00-03.jpg"]);
        let out_img =
            image::open(PathBuf::from(&folder_res.output_path).join("tela_001_00-00-03.jpg"))
                .expect("open exported jpg");
        assert_eq!(out_img.dimensions().1, 480);

        // Overwrite guard
        let err = export_conventional(&base_req, &MediaToolsConfig::default())
            .expect_err("must block overwrite");
        assert!(err.to_string().starts_with("TARGET_ALREADY_EXISTS:"));

        // 2. ZIP export
        let zip_req = ConventionalExportRequest {
            kind: ConventionalExportKind::ImagesZip,
            destination_path: root.join("frames.zip").to_string_lossy().to_string(),
            output_format: OutputImageFormat::Png,
            ..base_req.clone()
        };
        let zip_res =
            export_conventional(&zip_req, &MediaToolsConfig::default()).expect("zip export");
        assert!(PathBuf::from(&zip_res.output_path).is_file());

        // 3. PDF export
        let pdf_req = ConventionalExportRequest {
            kind: ConventionalExportKind::PdfDocument,
            destination_path: root.join("relatorio.pdf").to_string_lossy().to_string(),
            ..base_req
        };
        let pdf_res =
            export_conventional(&pdf_req, &MediaToolsConfig::default()).expect("pdf export");
        let pdf_bytes = fs::read(&pdf_res.output_path).expect("read pdf");
        assert!(pdf_bytes.starts_with(b"%PDF-1.4\n"));

        let _ = fs::remove_dir_all(&root);
    }
}
