use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{ColorType, GenericImageView};
use std::path::Path;
use thiserror::Error;

use crate::engine::extract::compute_output_dimensions;
use crate::types::{ContextFrameInput, ContextVideoSummary, PdfLayoutMode, ResolutionPreset};

#[derive(Debug, Error)]
pub enum PdfExportError {
    #[error("NO_FRAMES_SELECTED")]
    NoFramesSelected,
    #[error("SOURCE_FRAME_MISSING:{0}")]
    SourceFrameMissing(String),
    #[error("IMAGE_DECODE_FAILED:{0}")]
    ImageDecodeFailed(String),
    #[error("IMAGE_ENCODE_FAILED:{0}")]
    ImageEncodeFailed(String),
}

fn format_ts(seconds: f64) -> String {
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

fn format_bytes(bytes: u64) -> String {
    if bytes < 1024 {
        format!("{bytes} B")
    } else if bytes < 1024 * 1024 {
        format!("{:.1} KB", bytes as f64 / 1024.0)
    } else if bytes < 1024 * 1024 * 1024 {
        format!("{:.1} MB", bytes as f64 / (1024.0 * 1024.0))
    } else {
        format!("{:.2} GB", bytes as f64 / (1024.0 * 1024.0 * 1024.0))
    }
}

/// Encodes a UTF-8 string into a PDF WinAnsiEncoding literal string `(...)`,
/// escaping special chars and non-ASCII WinAnsi bytes as octal `\NNN`.
fn encode_pdf_winansi(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('(');
    for ch in text.chars() {
        let byte: u8 = match ch {
            '\u{0020}'..='\u{007E}' => ch as u8,
            '\u{00A0}'..='\u{00FF}' => ch as u8, // Latin-1 matches WinAnsi for 0xA0..0xFF
            '—' => 0x97,
            '–' => 0x96,
            '•' => 0x95,
            '“' => 0x93,
            '”' => 0x94,
            '‘' => 0x91,
            '’' => 0x92,
            '…' => 0x85,
            '€' => 0x80,
            _ => b'?',
        };

        match byte {
            b'(' => out.push_str("\\("),
            b')' => out.push_str("\\)"),
            b'\\' => out.push_str("\\\\"),
            0x20..=0x7E => out.push(byte as char),
            other => out.push_str(&format!("\\{other:03o}")),
        }
    }
    out.push(')');
    out
}

fn wrap_pdf_lines(text: &str, max_chars: usize, max_lines: usize) -> Vec<String> {
    let cleaned = text.trim();
    if cleaned.is_empty() || max_chars == 0 || max_lines == 0 {
        return Vec::new();
    }
    let mut lines: Vec<String> = Vec::new();
    let mut current = String::new();

    for word in cleaned.split_whitespace() {
        let wlen = word.chars().count();
        let clen = current.chars().count();
        if current.is_empty() {
            current = if wlen <= max_chars {
                word.to_string()
            } else {
                let cut: String = word.chars().take(max_chars.saturating_sub(3)).collect();
                format!("{cut}...")
            };
        } else if clen + 1 + wlen <= max_chars {
            current.push(' ');
            current.push_str(word);
        } else {
            lines.push(current);
            if lines.len() >= max_lines {
                if let Some(last) = lines.last_mut() {
                    let lc = last.chars().count();
                    if lc + 3 <= max_chars {
                        last.push_str("...");
                    } else {
                        let cut: String = last.chars().take(max_chars.saturating_sub(3)).collect();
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

struct EncodedPdfFrame {
    jpeg_bytes: Vec<u8>,
    width: u32,
    height: u32,
}

fn load_and_encode_frame_jpeg(
    frame: &ContextFrameInput,
    resolution: ResolutionPreset,
    quality: u8,
) -> Result<EncodedPdfFrame, PdfExportError> {
    let path = Path::new(&frame.file_path);
    if !path.is_file() {
        return Err(PdfExportError::SourceFrameMissing(frame.file_path.clone()));
    }

    let img = image::open(path)
        .map_err(|e| PdfExportError::ImageDecodeFailed(format!("{}: {e}", frame.file_path)))?;
    let (src_w, src_h) = img.dimensions();
    let (target_w, target_h) = compute_output_dimensions(src_w, src_h, resolution);
    // Cap PDF embedded resolution to 1920px max side to keep PDF responsive
    let scale = (1920.0 / f64::from(target_w.max(target_h).max(1))).min(1.0);
    let final_w = ((f64::from(target_w) * scale).round() as u32).max(2);
    let final_h = ((f64::from(target_h) * scale).round() as u32).max(2);

    let rgb = if final_w != src_w || final_h != src_h {
        img.resize_exact(final_w, final_h, FilterType::Triangle)
            .to_rgb8()
    } else {
        img.to_rgb8()
    };

    let mut jpeg_bytes = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_bytes, quality.clamp(50, 98));
    encoder
        .encode(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            ColorType::Rgb8.into(),
        )
        .map_err(|e| PdfExportError::ImageEncodeFailed(e.to_string()))?;

    Ok(EncodedPdfFrame {
        jpeg_bytes,
        width: rgb.width(),
        height: rgb.height(),
    })
}

pub fn build_pdf_document(
    title: &str,
    language: &str,
    video: &ContextVideoSummary,
    frames: &[ContextFrameInput],
    resolution: ResolutionPreset,
    quality: u8,
    layout: PdfLayoutMode,
) -> Result<Vec<u8>, PdfExportError> {
    if frames.is_empty() {
        return Err(PdfExportError::NoFramesSelected);
    }

    let is_en = language == "en-US";
    let (page_w, page_h, per_page): (f64, f64, usize) = match layout {
        PdfLayoutMode::OnePerPageLandscape => (841.89, 595.28, 1),
        PdfLayoutMode::TwoPerPagePortrait => (595.28, 841.89, 2),
    };

    let encoded_frames: Vec<EncodedPdfFrame> = frames
        .iter()
        .map(|f| load_and_encode_frame_jpeg(f, resolution, quality))
        .collect::<Result<Vec<_>, _>>()?;

    let total_pages = frames.len().div_ceil(per_page);

    // PDF object layout:
    // 1: Catalog
    // 2: Pages
    // 3: Helvetica (F1)
    // 4: Helvetica-Bold (F2)
    // 5..5+frames.len(): Image XObjects (Im0, Im1, ...)
    // Next: for each page -> (Page object, Content stream object)
    let first_img_obj_id = 5usize;
    let first_page_obj_id = first_img_obj_id + frames.len();

    let mut page_obj_ids: Vec<usize> = Vec::with_capacity(total_pages);
    let mut page_streams: Vec<(usize, usize, Vec<usize>, Vec<u8>)> =
        Vec::with_capacity(total_pages);

    let safe_title = if title.trim().is_empty() {
        if is_en {
            "ExtraiFrame Visual Report"
        } else {
            "Relatório Visual ExtraiFrame"
        }
    } else {
        title.trim()
    };

    let margin = 36.0f64;
    let usable_w = page_w - margin * 2.0;

    for page_idx in 0..total_pages {
        let start = page_idx * per_page;
        let end = (start + per_page).min(frames.len());
        let page_obj_id = first_page_obj_id + page_idx * 2;
        let content_obj_id = page_obj_id + 1;
        page_obj_ids.push(page_obj_id);

        let mut ops = String::new();
        let mut used_img_indices: Vec<usize> = Vec::new();

        // Header on page 1, compact running header on subsequent pages
        let mut cursor_top = page_h - margin;
        if page_idx == 0 {
            ops.push_str("0.1 0.1 0.1 rg\n");
            ops.push_str(&format!(
                "BT /F2 15 Tf {:.2} {:.2} Td {} Tj ET\n",
                margin,
                cursor_top - 14.0,
                encode_pdf_winansi(safe_title)
            ));
            let meta_line = if is_en {
                format!(
                    "Video: {} | {} | {}x{} | {:.2} fps | {} | {} | {} frames",
                    video.file_name,
                    format_ts(video.duration_seconds),
                    video.width,
                    video.height,
                    video.fps,
                    video.codec,
                    format_bytes(video.file_size_bytes),
                    frames.len()
                )
            } else {
                format!(
                    "Vídeo: {} | {} | {}x{} | {:.2} fps | {} | {} | {} frames",
                    video.file_name,
                    format_ts(video.duration_seconds),
                    video.width,
                    video.height,
                    video.fps,
                    video.codec,
                    format_bytes(video.file_size_bytes),
                    frames.len()
                )
            };
            ops.push_str("0.42 0.42 0.42 rg\n");
            ops.push_str(&format!(
                "BT /F1 8.5 Tf {:.2} {:.2} Td {} Tj ET\n",
                margin,
                cursor_top - 29.0,
                encode_pdf_winansi(&meta_line)
            ));
            ops.push_str(&format!(
                "0.82 0.82 0.82 RG 0.6 w {:.2} {:.2} m {:.2} {:.2} l S\n",
                margin,
                cursor_top - 37.0,
                page_w - margin,
                cursor_top - 37.0
            ));
            cursor_top -= 48.0;
        } else {
            ops.push_str("0.42 0.42 0.42 rg\n");
            ops.push_str(&format!(
                "BT /F1 8.5 Tf {:.2} {:.2} Td {} Tj ET\n",
                margin,
                cursor_top - 10.0,
                encode_pdf_winansi(safe_title)
            ));
            ops.push_str(&format!(
                "0.85 0.85 0.85 RG 0.5 w {:.2} {:.2} m {:.2} {:.2} l S\n",
                margin,
                cursor_top - 16.0,
                page_w - margin,
                cursor_top - 16.0
            ));
            cursor_top -= 26.0;
        }

        let footer_reserve = 28.0;
        let available_h = (cursor_top - margin - footer_reserve).max(120.0);
        let slot_gap = if per_page > 1 { 18.0 } else { 0.0 };
        let slot_h = (available_h - slot_gap * ((per_page - 1) as f64)) / (per_page as f64);

        for (slot_pos, frame_idx) in (start..end).enumerate() {
            used_img_indices.push(frame_idx);
            let frame = &frames[frame_idx];
            let enc = &encoded_frames[frame_idx];

            let slot_top = cursor_top - (slot_pos as f64) * (slot_h + slot_gap);
            let caption_reserve = 56.0;
            let img_box_h = (slot_h - caption_reserve).max(80.0);
            let img_box_w = usable_w;

            // Fit proportionally inside (img_box_w, img_box_h)
            let scale_w = img_box_w / f64::from(enc.width.max(1));
            let scale_h = img_box_h / f64::from(enc.height.max(1));
            let scale = scale_w.min(scale_h);
            let draw_w = f64::from(enc.width) * scale;
            let draw_h = f64::from(enc.height) * scale;
            let draw_x = margin + (img_box_w - draw_w) / 2.0;
            let draw_y = slot_top - img_box_h + (img_box_h - draw_h) / 2.0;

            // Subtle frame backdrop & border
            ops.push_str(&format!(
                "0.96 0.96 0.96 rg {:.2} {:.2} {:.2} {:.2} re f\n",
                margin,
                slot_top - img_box_h,
                img_box_w,
                img_box_h
            ));
            ops.push_str(&format!(
                "q {:.2} 0 0 {:.2} {:.2} {:.2} cm /Im{} Do Q\n",
                draw_w, draw_h, draw_x, draw_y, frame_idx
            ));
            ops.push_str(&format!(
                "0.78 0.78 0.78 RG 0.6 w {:.2} {:.2} {:.2} {:.2} re S\n",
                margin,
                slot_top - img_box_h,
                img_box_w,
                img_box_h
            ));

            // Frame caption line: #001 — 00:00:05 [IMPORTANTE]
            let badge = if frame.important {
                if is_en {
                    "  [IMPORTANT]"
                } else {
                    "  [IMPORTANTE]"
                }
            } else {
                ""
            };
            let heading = format!(
                "Frame #{:03} — {} ({}x{}){}",
                frame_idx + 1,
                format_ts(frame.timestamp_seconds),
                enc.width,
                enc.height,
                badge
            );
            let mut text_y = slot_top - img_box_h - 14.0;
            ops.push_str("0.1 0.1 0.1 rg\n");
            ops.push_str(&format!(
                "BT /F2 9.5 Tf {:.2} {:.2} Td {} Tj ET\n",
                margin,
                text_y,
                encode_pdf_winansi(&heading)
            ));
            text_y -= 13.0;

            let max_chars = ((usable_w / 4.7) as usize).max(40);
            let mut note_lines: Vec<String> = Vec::new();
            if !frame.description.trim().is_empty() {
                let prefix = if is_en {
                    "Description: "
                } else {
                    "Descrição: "
                };
                note_lines.extend(wrap_pdf_lines(
                    &format!("{prefix}{}", frame.description.trim()),
                    max_chars,
                    2,
                ));
            }
            if !frame.notes.trim().is_empty() && note_lines.len() < 3 {
                let prefix = if is_en { "Notes: " } else { "Observações: " };
                note_lines.extend(wrap_pdf_lines(
                    &format!("{prefix}{}", frame.notes.trim()),
                    max_chars,
                    3 - note_lines.len(),
                ));
            }

            ops.push_str("0.28 0.28 0.28 rg\n");
            for line in note_lines.into_iter().take(3) {
                ops.push_str(&format!(
                    "BT /F1 8.5 Tf {:.2} {:.2} Td {} Tj ET\n",
                    margin,
                    text_y,
                    encode_pdf_winansi(&line)
                ));
                text_y -= 11.5;
            }
        }

        // Page footer
        let footer_left = "ExtraiFrame — Local & Offline";
        let footer_right = if is_en {
            format!("Page {} / {}", page_idx + 1, total_pages)
        } else {
            format!("Página {} / {}", page_idx + 1, total_pages)
        };
        ops.push_str("0.5 0.5 0.5 rg\n");
        ops.push_str(&format!(
            "BT /F1 8 Tf {:.2} {:.2} Td {} Tj ET\n",
            margin,
            margin - 12.0,
            encode_pdf_winansi(footer_left)
        ));
        ops.push_str(&format!(
            "BT /F1 8 Tf {:.2} {:.2} Td {} Tj ET\n",
            page_w - margin - 62.0,
            margin - 12.0,
            encode_pdf_winansi(&footer_right)
        ));

        page_streams.push((
            page_obj_id,
            content_obj_id,
            used_img_indices,
            ops.into_bytes(),
        ));
    }

    // Assemble final PDF binary with exact xref byte offsets
    let total_objects = first_page_obj_id + total_pages * 2 - 1;
    let mut pdf: Vec<u8> = Vec::with_capacity(64 * 1024);
    let mut offsets: Vec<usize> = vec![0; total_objects + 1];

    pdf.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    // 1: Catalog
    offsets[1] = pdf.len();
    pdf.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // 2: Pages
    offsets[2] = pdf.len();
    let kids = page_obj_ids
        .iter()
        .map(|id| format!("{id} 0 R"))
        .collect::<Vec<_>>()
        .join(" ");
    pdf.extend_from_slice(
        format!(
            "2 0 obj\n<< /Type /Pages /Kids [ {kids} ] /Count {} >>\nendobj\n",
            page_obj_ids.len()
        )
        .as_bytes(),
    );

    // 3: Helvetica
    offsets[3] = pdf.len();
    pdf.extend_from_slice(
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    );

    // 4: Helvetica-Bold
    offsets[4] = pdf.len();
    pdf.extend_from_slice(
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    );

    // Image XObjects
    for (idx, enc) in encoded_frames.iter().enumerate() {
        let obj_id = first_img_obj_id + idx;
        offsets[obj_id] = pdf.len();
        pdf.extend_from_slice(
            format!(
                "{obj_id} 0 obj\n<< /Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
                enc.width,
                enc.height,
                enc.jpeg_bytes.len()
            )
            .as_bytes(),
        );
        pdf.extend_from_slice(&enc.jpeg_bytes);
        pdf.extend_from_slice(b"\nendstream\nendobj\n");
    }

    // Page and content objects
    for (page_obj_id, content_obj_id, used_imgs, stream_bytes) in page_streams {
        let xobj_entries = used_imgs
            .iter()
            .map(|idx| format!("/Im{} {} 0 R", idx, first_img_obj_id + idx))
            .collect::<Vec<_>>()
            .join(" ");

        offsets[page_obj_id] = pdf.len();
        pdf.extend_from_slice(
            format!(
                "{page_obj_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w:.2} {page_h:.2}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << {xobj_entries} >> >> /Contents {content_obj_id} 0 R >>\nendobj\n"
            )
            .as_bytes(),
        );

        offsets[content_obj_id] = pdf.len();
        pdf.extend_from_slice(
            format!(
                "{content_obj_id} 0 obj\n<< /Length {} >>\nstream\n",
                stream_bytes.len()
            )
            .as_bytes(),
        );
        pdf.extend_from_slice(&stream_bytes);
        pdf.extend_from_slice(b"\nendstream\nendobj\n");
    }

    // Cross-reference table
    let xref_offset = pdf.len();
    pdf.extend_from_slice(format!("xref\n0 {}\n", total_objects + 1).as_bytes());
    pdf.extend_from_slice(b"0000000000 65535 f \n");
    for offset in offsets.iter().skip(1) {
        pdf.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
    }

    pdf.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
            total_objects + 1
        )
        .as_bytes(),
    );

    Ok(pdf)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::FrameSource;
    use image::{Rgb, RgbImage};
    use std::fs;

    #[test]
    fn builds_valid_pdf_with_embedded_jpegs_and_no_host_paths() {
        let root = std::env::temp_dir()
            .join("extraiframe_pdf_test")
            .join(uuid::Uuid::new_v4().to_string());
        let secret = root.join("PrivateUserSecretDir");
        fs::create_dir_all(&secret).expect("create secret");

        let img_path = secret.join("frame_a.png");
        RgbImage::from_pixel(400, 225, Rgb([40, 120, 200]))
            .save(&img_path)
            .expect("save png");

        let video = ContextVideoSummary {
            file_name: "demo_checkout.mp4".to_string(),
            extension: "mp4".to_string(),
            file_size_bytes: 2_000_000,
            duration_seconds: 12.0,
            width: 1920,
            height: 1080,
            fps: 30.0,
            codec: "h264".to_string(),
            format_name: "mp4".to_string(),
        };

        let frames = vec![
            ContextFrameInput {
                file_path: img_path.to_string_lossy().to_string(),
                timestamp_seconds: 1.5,
                width: 400,
                height: 225,
                source: FrameSource::Smart,
                important: true,
                description: "Confirmação de pagamento — tela principal".to_string(),
                notes: "Sem erro visível".to_string(),
                change_reason: None,
            },
            ContextFrameInput {
                file_path: img_path.to_string_lossy().to_string(),
                timestamp_seconds: 6.0,
                width: 400,
                height: 225,
                source: FrameSource::Manual,
                important: false,
                description: "Resumo final".to_string(),
                notes: String::new(),
                change_reason: None,
            },
        ];

        let pdf = build_pdf_document(
            "Análise de Checkout",
            "pt-BR",
            &video,
            &frames,
            ResolutionPreset::P720,
            85,
            PdfLayoutMode::TwoPerPagePortrait,
        )
        .expect("build pdf");

        assert!(pdf.starts_with(b"%PDF-1.4\n"));
        let lossy = String::from_utf8_lossy(&pdf);
        assert!(lossy.contains("%%EOF"));
        assert!(lossy.contains("/Subtype /Image"));
        assert!(lossy.contains("/Filter /DCTDecode"));
        assert!(lossy.contains("/Count 1"));
        assert!(!lossy.contains("PrivateUserSecretDir"));

        let landscape = build_pdf_document(
            "Checkout Analysis",
            "en-US",
            &video,
            &frames,
            ResolutionPreset::Original,
            85,
            PdfLayoutMode::OnePerPageLandscape,
        )
        .expect("build landscape pdf");
        assert!(String::from_utf8_lossy(&landscape).contains("/Count 2"));

        let _ = fs::remove_dir_all(&root);
    }
}
