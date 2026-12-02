use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::imageops::FilterType;
use image::{ColorType, DynamicImage, GenericImageView, ImageEncoder, Rgb, RgbImage};
use std::fs::{self, File};
use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};
use thiserror::Error;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::engine::bitmap_font::{
    draw_rect_border, draw_text, fill_rect, is_dark_color, parse_hex_color, GLYPH_ADVANCE,
    GLYPH_HEIGHT,
};
use crate::engine::context_export::sanitize_folder_slug;
use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::types::{
    ContextFrameInput, MediaToolsConfig, MosaicExportKind, MosaicExportRequest, MosaicExportResult,
    OutputImageFormat,
};

#[derive(Debug, Error)]
pub enum MosaicExportError {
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

fn format_ts_display(seconds: f64) -> String {
    let safe = if seconds.is_finite() && seconds > 0.0 {
        seconds
    } else {
        0.0
    };
    let total = safe.floor() as u64;
    let h = total / 3600;
    let m = (total % 3600) / 60;
    let s = total % 60;
    format!("{h:02}:{m:02}:{s:02}")
}

fn wrap_lines(text: &str, max_chars_per_line: usize, max_lines: usize) -> Vec<String> {
    let cleaned = text.trim();
    if cleaned.is_empty() || max_chars_per_line == 0 || max_lines == 0 {
        return Vec::new();
    }

    let mut lines: Vec<String> = Vec::new();
    let mut current = String::new();

    for word in cleaned.split_whitespace() {
        let word_len = word.chars().count();
        let cur_len = current.chars().count();
        if current.is_empty() {
            if word_len <= max_chars_per_line {
                current.push_str(word);
            } else {
                let truncated: String = word
                    .chars()
                    .take(max_chars_per_line.saturating_sub(3))
                    .collect();
                current = format!("{truncated}...");
            }
        } else if cur_len + 1 + word_len <= max_chars_per_line {
            current.push(' ');
            current.push_str(word);
        } else {
            lines.push(current);
            if lines.len() >= max_lines {
                // Append ellipsis to last line if words remain
                if let Some(last) = lines.last_mut() {
                    let lc = last.chars().count();
                    if lc + 3 <= max_chars_per_line {
                        last.push_str("...");
                    } else {
                        let cut: String = last
                            .chars()
                            .take(max_chars_per_line.saturating_sub(3))
                            .collect();
                        *last = format!("{cut}...");
                    }
                }
                return lines;
            }
            current = word.to_string();
        }
    }

    if !current.is_empty() && lines.len() < max_lines {
        lines.push(current);
    }

    lines
}

fn compute_cell_image_height(frames: &[ContextFrameInput], cell_width: u32) -> u32 {
    let (ref_w, ref_h) = frames
        .first()
        .map(|f| (f.width.max(1), f.height.max(1)))
        .unwrap_or((16, 9));
    let ratio = f64::from(ref_h) / f64::from(ref_w);
    let clamped_ratio = ratio.clamp(0.35, 1.8);
    ((f64::from(cell_width) * clamped_ratio).round() as u32).clamp(120, 960)
}

fn render_sheet_image(
    sheet_frames: &[(usize, &ContextFrameInput)],
    sheet_index: usize,
    total_sheets: usize,
    total_frames: usize,
    req: &MosaicExportRequest,
) -> Result<RgbImage, MosaicExportError> {
    let columns = req.columns.clamp(1, 6);
    let cell_width = req.cell_width.clamp(240, 1024);
    let spacing = req.spacing.min(64);
    let margin = req.margin.min(80);
    let cell_img_height = compute_cell_image_height(&req.frames, cell_width);

    let text_scale: u32 = if cell_width >= 480 { 2 } else { 1 };
    let line_h = GLYPH_HEIGHT * text_scale + 4 * text_scale;
    let has_top_caption = req.show_numbers || req.show_timestamps;
    let has_desc_caption = req.show_descriptions;

    let caption_height = if !has_top_caption && !has_desc_caption {
        0
    } else {
        let mut h = 8 * text_scale;
        if has_top_caption {
            h += line_h;
        }
        if has_desc_caption {
            h += line_h * 2 + 2 * text_scale;
        }
        h
    };

    let cell_total_height = cell_img_height + caption_height;
    let rows = (sheet_frames.len() as u32).div_ceil(columns);
    let cols_used = columns.min(sheet_frames.len().max(1) as u32);
    let grid_cols = if total_sheets > 1 { columns } else { cols_used };

    let header_scale: u32 = if cell_width >= 400 { 2 } else { 1 };
    let header_height = if req.show_header {
        GLYPH_HEIGHT * header_scale + 18 * header_scale
    } else {
        0
    };

    let canvas_w = margin * 2 + grid_cols * cell_width + grid_cols.saturating_sub(1) * spacing;
    let canvas_h =
        margin * 2 + header_height + rows * cell_total_height + rows.saturating_sub(1) * spacing;

    let bg = parse_hex_color(&req.background_hex);
    let dark = is_dark_color(bg);
    let fg_primary = if dark {
        Rgb([242, 242, 242])
    } else {
        Rgb([20, 20, 20])
    };
    let fg_muted = if dark {
        Rgb([175, 175, 175])
    } else {
        Rgb([95, 95, 95])
    };
    let card_bg = if dark {
        Rgb([
            bg[0].saturating_add(12),
            bg[1].saturating_add(12),
            bg[2].saturating_add(12),
        ])
    } else {
        Rgb([
            bg[0].saturating_sub(10),
            bg[1].saturating_sub(10),
            bg[2].saturating_sub(10),
        ])
    };
    let border_col = if dark {
        Rgb([62, 62, 62])
    } else {
        Rgb([208, 208, 208])
    };
    let letterbox_bg = if dark {
        Rgb([8, 8, 8])
    } else {
        Rgb([235, 235, 235])
    };

    let mut canvas = RgbImage::from_pixel(canvas_w, canvas_h, bg);

    // Optional header
    if req.show_header {
        let is_en = req.language == "en-US";
        let fallback_title = if is_en {
            "ExtraiFrame Visual Mosaic"
        } else {
            "Mosaico Visual ExtraiFrame"
        };
        let header_title = if req.title.trim().is_empty() {
            fallback_title.to_string()
        } else {
            req.title.trim().to_string()
        };
        let meta_str = if is_en {
            format!(
                "Sheet {}/{} | {} frames",
                sheet_index + 1,
                total_sheets,
                total_frames
            )
        } else {
            format!(
                "Folha {}/{} | {} frames",
                sheet_index + 1,
                total_sheets,
                total_frames
            )
        };
        let full_header = format!("{header_title}  -  {meta_str}");
        let max_header_w = canvas_w.saturating_sub(margin * 2);
        draw_text(
            &mut canvas,
            margin,
            margin + 4 * header_scale,
            &full_header,
            header_scale,
            fg_primary,
            max_header_w,
        );
        fill_rect(
            &mut canvas,
            margin,
            margin + header_height.saturating_sub(8),
            max_header_w,
            1,
            border_col,
        );
    }

    // Draw each frame cell
    for (slot_idx, (global_idx, frame)) in sheet_frames.iter().enumerate() {
        let col = (slot_idx as u32) % grid_cols;
        let row = (slot_idx as u32) / grid_cols;
        let cell_x = margin + col * (cell_width + spacing);
        let cell_y = margin + header_height + row * (cell_total_height + spacing);

        fill_rect(
            &mut canvas,
            cell_x,
            cell_y,
            cell_width,
            cell_total_height,
            card_bg,
        );
        fill_rect(
            &mut canvas,
            cell_x,
            cell_y,
            cell_width,
            cell_img_height,
            letterbox_bg,
        );

        let src_path = Path::new(&frame.file_path);
        if !src_path.is_file() {
            return Err(MosaicExportError::SourceFrameMissing(
                frame.file_path.clone(),
            ));
        }

        let decoded: DynamicImage = image::open(src_path).map_err(|e| {
            MosaicExportError::ImageDecodeFailed(format!("{}: {e}", frame.file_path))
        })?;
        let (src_w, src_h) = decoded.dimensions();
        if src_w > 0 && src_h > 0 {
            let scale_w = f64::from(cell_width) / f64::from(src_w);
            let scale_h = f64::from(cell_img_height) / f64::from(src_h);
            let scale = scale_w.min(scale_h);
            let target_w = ((f64::from(src_w) * scale).round() as u32).clamp(1, cell_width);
            let target_h = ((f64::from(src_h) * scale).round() as u32).clamp(1, cell_img_height);

            let resized = decoded
                .resize_exact(target_w, target_h, FilterType::Triangle)
                .to_rgb8();
            let offset_x = cell_x + (cell_width - target_w) / 2;
            let offset_y = cell_y + (cell_img_height - target_h) / 2;

            for py in 0..target_h {
                for px in 0..target_w {
                    canvas.put_pixel(offset_x + px, offset_y + py, *resized.get_pixel(px, py));
                }
            }
        }

        // Caption strip
        if caption_height > 0 {
            let pad_x = 6 * text_scale;
            let max_text_w = cell_width.saturating_sub(pad_x * 2);
            let mut cursor_y = cell_y + cell_img_height + 4 * text_scale;

            if has_top_caption {
                let mut parts: Vec<String> = Vec::new();
                if req.show_numbers {
                    parts.push(format!("#{:03}", global_idx + 1));
                }
                if req.show_timestamps {
                    parts.push(format_ts_display(frame.timestamp_seconds));
                }
                if frame.important {
                    parts.push(if req.language == "en-US" {
                        "[IMPORTANT]".to_string()
                    } else {
                        "[IMPORTANTE]".to_string()
                    });
                }
                let meta_line = parts.join("  ");
                draw_text(
                    &mut canvas,
                    cell_x + pad_x,
                    cursor_y,
                    &meta_line,
                    text_scale,
                    fg_primary,
                    max_text_w,
                );
                cursor_y += line_h;
            }

            if has_desc_caption {
                let desc_text = if !frame.description.trim().is_empty() {
                    frame.description.trim()
                } else {
                    frame.notes.trim()
                };
                if !desc_text.is_empty() {
                    let char_adv = GLYPH_ADVANCE * text_scale;
                    let max_chars = (max_text_w / char_adv).max(8) as usize;
                    let lines = wrap_lines(desc_text, max_chars, 2);
                    for line in lines {
                        draw_text(
                            &mut canvas,
                            cell_x + pad_x,
                            cursor_y,
                            &line,
                            text_scale,
                            fg_muted,
                            max_text_w,
                        );
                        cursor_y += line_h;
                    }
                }
            }
        }

        // Crisp cell border (highlight slightly if important)
        let cell_border = if frame.important {
            fg_primary
        } else {
            border_col
        };
        draw_rect_border(
            &mut canvas,
            cell_x,
            cell_y,
            cell_width,
            cell_total_height,
            cell_border,
        );
    }

    Ok(canvas)
}

pub fn encode_rgb_image(
    img: &RgbImage,
    format: OutputImageFormat,
    quality: u8,
    config: &MediaToolsConfig,
) -> Result<Vec<u8>, MosaicExportError> {
    let q = quality.clamp(40, 100);
    match format {
        OutputImageFormat::Png => {
            let mut out = Vec::new();
            let encoder = PngEncoder::new(&mut out);
            encoder
                .write_image(
                    img.as_raw(),
                    img.width(),
                    img.height(),
                    ColorType::Rgb8.into(),
                )
                .map_err(|e| MosaicExportError::ImageEncodeFailed(e.to_string()))?;
            Ok(out)
        }
        OutputImageFormat::Jpg => {
            let mut out = Vec::new();
            let mut encoder = JpegEncoder::new_with_quality(&mut out, q);
            encoder
                .encode(
                    img.as_raw(),
                    img.width(),
                    img.height(),
                    ColorType::Rgb8.into(),
                )
                .map_err(|e| MosaicExportError::ImageEncodeFailed(e.to_string()))?;
            Ok(out)
        }
        OutputImageFormat::Webp => {
            // Prefer FFmpeg libwebp for true quality control; fallback to native lossless WebP
            if let Ok(ffmpeg) = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref()) {
                let tmp_dir = std::env::temp_dir().join("extraiframe_mosaic_webp");
                let _ = fs::create_dir_all(&tmp_dir);
                let token = uuid::Uuid::new_v4().to_string();
                let tmp_png = tmp_dir.join(format!("{token}.png"));
                let tmp_webp = tmp_dir.join(format!("{token}.webp"));

                let png_bytes = encode_rgb_image(img, OutputImageFormat::Png, 100, config)?;
                fs::write(&tmp_png, png_bytes)?;

                let mut cmd = create_secure_command(&ffmpeg.path);
                cmd.args([
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-i",
                    &tmp_png.to_string_lossy(),
                    "-frames:v",
                    "1",
                    "-c:v",
                    "libwebp",
                    "-quality",
                    &q.to_string(),
                    &tmp_webp.to_string_lossy(),
                ]);

                let output = cmd.output();
                let _ = fs::remove_file(&tmp_png);
                if let Ok(res) = output {
                    if res.status.success() && tmp_webp.is_file() {
                        let bytes = fs::read(&tmp_webp)?;
                        let _ = fs::remove_file(&tmp_webp);
                        return Ok(bytes);
                    }
                }
                let _ = fs::remove_file(&tmp_webp);
            }

            let mut out = Cursor::new(Vec::new());
            DynamicImage::ImageRgb8(img.clone())
                .write_to(&mut out, image::ImageFormat::WebP)
                .map_err(|e| MosaicExportError::ImageEncodeFailed(e.to_string()))?;
            Ok(out.into_inner())
        }
    }
}

/// Renders a clean default contact sheet JPEG for embedding in AI Context packages (`mosaico.jpg`).
pub fn render_ai_context_mosaic_jpeg(
    frames: &[ContextFrameInput],
    title: &str,
    language: &str,
    quality: u8,
) -> Result<Vec<u8>, MosaicExportError> {
    if frames.is_empty() {
        return Err(MosaicExportError::NoFramesSelected);
    }
    let cols = if frames.len() <= 2 {
        frames.len() as u32
    } else if frames.len() <= 6 {
        3
    } else {
        4
    };
    let req = MosaicExportRequest {
        kind: MosaicExportKind::SingleImage,
        destination_path: String::new(),
        overwrite: true,
        title: title.to_string(),
        language: language.to_string(),
        columns: cols,
        max_images_per_sheet: frames.len().min(36) as u32,
        cell_width: 480,
        spacing: 16,
        margin: 24,
        background_hex: "#141414".to_string(),
        show_header: true,
        show_numbers: true,
        show_timestamps: true,
        show_descriptions: true,
        output_format: OutputImageFormat::Jpg,
        quality: quality.clamp(75, 95),
        frames: frames.iter().take(36).cloned().collect(),
    };

    let indexed: Vec<(usize, &ContextFrameInput)> = req.frames.iter().enumerate().collect();
    let img = render_sheet_image(&indexed, 0, 1, frames.len(), &req)?;
    encode_rgb_image(
        &img,
        OutputImageFormat::Jpg,
        req.quality,
        &MediaToolsConfig::default(),
    )
}

pub fn export_mosaic(
    req: &MosaicExportRequest,
    config: &MediaToolsConfig,
) -> Result<MosaicExportResult, MosaicExportError> {
    if req.frames.is_empty() {
        return Err(MosaicExportError::NoFramesSelected);
    }
    let dest_trimmed = req.destination_path.trim();
    if dest_trimmed.is_empty() {
        return Err(MosaicExportError::InvalidDestination(
            "empty destination path".to_string(),
        ));
    }

    let per_sheet = req.max_images_per_sheet.clamp(1, 64) as usize;
    let indexed: Vec<(usize, &ContextFrameInput)> = req.frames.iter().enumerate().collect();
    let chunks: Vec<&[(usize, &ContextFrameInput)]> = indexed.chunks(per_sheet).collect();
    let total_sheets = chunks.len();
    let ext = req.output_format.extension();

    // Render all sheets into encoded bytes
    let mut rendered_sheets: Vec<(String, Vec<u8>, u32, u32)> = Vec::with_capacity(total_sheets);
    for (sheet_idx, chunk) in chunks.iter().enumerate() {
        let img = render_sheet_image(chunk, sheet_idx, total_sheets, req.frames.len(), req)?;
        let (w, h) = img.dimensions();
        let bytes = encode_rgb_image(&img, req.output_format, req.quality, config)?;
        let file_name = if total_sheets == 1 {
            format!("mosaico.{ext}")
        } else {
            format!("mosaico_{:02}.{ext}", sheet_idx + 1)
        };
        rendered_sheets.push((file_name, bytes, w, h));
    }

    let first_w = rendered_sheets.first().map(|s| s.2).unwrap_or(0);
    let first_h = rendered_sheets.first().map(|s| s.3).unwrap_or(0);

    match req.kind {
        MosaicExportKind::SingleImage => {
            let mut dest = PathBuf::from(dest_trimmed);
            if dest.extension().is_none() {
                dest.set_extension(ext);
            }
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent)?;
            }

            if total_sheets == 1 {
                if dest.exists() && !req.overwrite {
                    return Err(MosaicExportError::TargetAlreadyExists(
                        dest.to_string_lossy().to_string(),
                    ));
                }
                let (_, bytes, _, _) = &rendered_sheets[0];
                fs::write(&dest, bytes)?;
                let name = dest
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| format!("mosaico.{ext}"));
                Ok(MosaicExportResult {
                    output_path: dest.to_string_lossy().to_string(),
                    kind: req.kind,
                    sheets_generated: 1,
                    exported_frames: req.frames.len() as u32,
                    sheet_width: first_w,
                    sheet_height: first_h,
                    total_bytes: bytes.len() as u64,
                    files_written: vec![name],
                })
            } else {
                let parent = dest.parent().unwrap_or_else(|| Path::new("."));
                let stem = dest
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| "mosaico".to_string());
                let mut targets: Vec<(PathBuf, String, &Vec<u8>)> = Vec::new();
                for (i, (_, bytes, _, _)) in rendered_sheets.iter().enumerate() {
                    let fname = format!("{stem}_{:02}.{ext}", i + 1);
                    let path = parent.join(&fname);
                    if path.exists() && !req.overwrite {
                        return Err(MosaicExportError::TargetAlreadyExists(
                            path.to_string_lossy().to_string(),
                        ));
                    }
                    targets.push((path, fname, bytes));
                }
                let mut total_bytes = 0u64;
                let mut files_written = Vec::new();
                for (path, fname, bytes) in targets {
                    fs::write(&path, bytes)?;
                    total_bytes += bytes.len() as u64;
                    files_written.push(fname);
                }
                Ok(MosaicExportResult {
                    output_path: parent.to_string_lossy().to_string(),
                    kind: req.kind,
                    sheets_generated: total_sheets as u32,
                    exported_frames: req.frames.len() as u32,
                    sheet_width: first_w,
                    sheet_height: first_h,
                    total_bytes,
                    files_written,
                })
            }
        }
        MosaicExportKind::Folder => {
            let parent = PathBuf::from(dest_trimmed);
            if !parent.exists() || !parent.is_dir() {
                return Err(MosaicExportError::InvalidDestination(
                    "destination must be an existing directory".to_string(),
                ));
            }
            let slug = sanitize_folder_slug(&req.title).replace("contexto-", "mosaico-");
            let target_dir = parent.join(slug);
            if target_dir.exists() && !req.overwrite {
                return Err(MosaicExportError::TargetAlreadyExists(
                    target_dir.to_string_lossy().to_string(),
                ));
            }
            fs::create_dir_all(&target_dir)?;

            let mut total_bytes = 0u64;
            let mut files_written = Vec::new();
            for (fname, bytes, _, _) in &rendered_sheets {
                fs::write(target_dir.join(fname), bytes)?;
                total_bytes += bytes.len() as u64;
                files_written.push(fname.clone());
            }

            Ok(MosaicExportResult {
                output_path: target_dir.to_string_lossy().to_string(),
                kind: req.kind,
                sheets_generated: total_sheets as u32,
                exported_frames: req.frames.len() as u32,
                sheet_width: first_w,
                sheet_height: first_h,
                total_bytes,
                files_written,
            })
        }
        MosaicExportKind::Zip => {
            let mut dest = PathBuf::from(dest_trimmed);
            if dest.extension().is_none() {
                dest.set_extension("zip");
            }
            if dest.exists() && !req.overwrite {
                return Err(MosaicExportError::TargetAlreadyExists(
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
            let mut files_written = Vec::new();
            for (fname, bytes, _, _) in &rendered_sheets {
                zip.start_file(fname, options)?;
                zip.write_all(bytes)?;
                files_written.push(fname.clone());
            }
            zip.finish()?;

            let total_bytes = fs::metadata(&dest)?.len();
            Ok(MosaicExportResult {
                output_path: dest.to_string_lossy().to_string(),
                kind: req.kind,
                sheets_generated: total_sheets as u32,
                exported_frames: req.frames.len() as u32,
                sheet_width: first_w,
                sheet_height: first_h,
                total_bytes,
                files_written,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::FrameSource;

    fn write_sample_png(path: &Path, r: u8, g: u8, b: u8) {
        let img = RgbImage::from_pixel(320, 180, Rgb([r, g, b]));
        img.save(path).expect("save sample png");
    }

    #[test]
    fn generates_multi_sheet_mosaic_folder_and_zip_with_overwrite_guard() {
        let root = std::env::temp_dir()
            .join("extraiframe_mosaic_test")
            .join(uuid::Uuid::new_v4().to_string());
        fs::create_dir_all(&root).expect("create root");

        let mut frames = Vec::new();
        for i in 0..5 {
            let p = root.join(format!("src_{i}.png"));
            write_sample_png(&p, (i * 45) as u8, 100, 180);
            frames.push(ContextFrameInput {
                file_path: p.to_string_lossy().to_string(),
                timestamp_seconds: (i as f64) * 2.5,
                width: 320,
                height: 180,
                source: FrameSource::Smart,
                important: i == 2,
                description: format!("Ação na tela {i} — confirmação"),
                notes: String::new(),
                change_reason: None,
            });
        }

        let req = MosaicExportRequest {
            kind: MosaicExportKind::Folder,
            destination_path: root.to_string_lossy().to_string(),
            overwrite: false,
            title: "Fluxo de Login".to_string(),
            language: "pt-BR".to_string(),
            columns: 2,
            max_images_per_sheet: 4,
            cell_width: 360,
            spacing: 12,
            margin: 20,
            background_hex: "#141414".to_string(),
            show_header: true,
            show_numbers: true,
            show_timestamps: true,
            show_descriptions: true,
            output_format: OutputImageFormat::Jpg,
            quality: 88,
            frames: frames.clone(),
        };

        let res = export_mosaic(&req, &MediaToolsConfig::default()).expect("mosaic folder export");
        assert_eq!(res.sheets_generated, 2);
        assert_eq!(res.exported_frames, 5);
        assert_eq!(res.files_written, vec!["mosaico_01.jpg", "mosaico_02.jpg"]);
        assert!(PathBuf::from(&res.output_path)
            .join("mosaico_01.jpg")
            .is_file());
        assert!(PathBuf::from(&res.output_path)
            .join("mosaico_02.jpg")
            .is_file());

        // Overwrite guard must block second call with overwrite=false
        let err =
            export_mosaic(&req, &MediaToolsConfig::default()).expect_err("must block overwrite");
        assert!(err.to_string().starts_with("TARGET_ALREADY_EXISTS:"));

        // ZIP export
        let zip_req = MosaicExportRequest {
            kind: MosaicExportKind::Zip,
            destination_path: root.join("mosaicos.zip").to_string_lossy().to_string(),
            output_format: OutputImageFormat::Png,
            ..req
        };
        let zip_res =
            export_mosaic(&zip_req, &MediaToolsConfig::default()).expect("mosaic zip export");
        assert_eq!(zip_res.sheets_generated, 2);
        assert!(PathBuf::from(&zip_res.output_path).is_file());

        let _ = fs::remove_dir_all(&root);
    }
}
