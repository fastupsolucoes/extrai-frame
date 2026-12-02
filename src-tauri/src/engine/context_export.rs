use serde::Serialize;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use thiserror::Error;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::engine::extract::compute_output_dimensions;
use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::engine::mosaic::render_ai_context_mosaic_jpeg;
use crate::types::{
    ChangeReason, ContextExportKind, ContextExportRequest, ContextExportResult, ContextFrameInput,
    FrameSource, MediaToolsConfig, OutputImageFormat, ResolutionPreset,
};

#[derive(Debug, Error)]
pub enum ContextExportError {
    #[error("INVALID_DESTINATION:{0}")]
    InvalidDestination(String),
    #[error("NO_FRAMES_SELECTED")]
    NoFramesSelected,
    #[error("TARGET_ALREADY_EXISTS:{0}")]
    TargetAlreadyExists(String),
    #[error("SOURCE_FRAME_MISSING:{0}")]
    SourceFrameMissing(String),
    #[error("FFMPEG_UNAVAILABLE:{0}")]
    FfmpegUnavailable(String),
    #[error("IMAGE_TRANSCODE_FAILED:{0}")]
    ImageTranscodeFailed(String),
    #[error("IO_ERROR:{0}")]
    Io(#[from] std::io::Error),
    #[error("ZIP_ERROR:{0}")]
    Zip(#[from] zip::result::ZipError),
    #[error("SERIALIZE_ERROR:{0}")]
    Serialize(#[from] serde_json::Error),
}

const WINDOWS_RESERVED: &[&str] = &[
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
    "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

pub fn sanitize_folder_slug(raw_title: &str) -> String {
    let mut slug = String::new();
    let mut last_dash = false;

    for raw_ch in raw_title.trim().chars() {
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
                ' ' | '_' | '-' | '/' | '\\' | '.' => Some('-'),
                _ => None,
            };

            if let Some(c) = mapped {
                if c == '-' {
                    if !slug.is_empty() && !last_dash {
                        slug.push('-');
                        last_dash = true;
                    }
                } else {
                    slug.push(c);
                    last_dash = false;
                }
            }
            if slug.len() >= 48 {
                break;
            }
        }
        if slug.len() >= 48 {
            break;
        }
    }

    let trimmed = slug.trim_matches('-').to_string();
    if trimmed.is_empty() || WINDOWS_RESERVED.contains(&trimmed.as_str()) {
        "contexto-ia".to_string()
    } else if trimmed.starts_with("contexto-") || trimmed.starts_with("context-") {
        trimmed
    } else {
        format!("contexto-{trimmed}")
    }
}

fn format_ts_display(seconds: f64) -> String {
    let safe = if seconds.is_finite() && seconds > 0.0 {
        seconds
    } else {
        0.0
    };
    let total_millis = (safe * 1000.0).round() as u64;
    let hours = total_millis / 3_600_000;
    let minutes = (total_millis % 3_600_000) / 60_000;
    let secs = (total_millis % 60_000) / 1_000;
    let millis = total_millis % 1_000;
    format!("{hours:02}:{minutes:02}:{secs:02}.{millis:03}")
}

fn format_ts_filename(seconds: f64) -> String {
    let safe = if seconds.is_finite() && seconds > 0.0 {
        seconds
    } else {
        0.0
    };
    let total_secs = safe.round() as u64;
    let hours = total_secs / 3600;
    let minutes = (total_secs % 3600) / 60;
    let secs = total_secs % 60;
    format!("{hours:02}-{minutes:02}-{secs:02}")
}

fn format_size_human(bytes: u64) -> String {
    let units = ["B", "KB", "MB", "GB"];
    let mut val = bytes as f64;
    let mut idx = 0usize;
    while val >= 1024.0 && idx < units.len() - 1 {
        val /= 1024.0;
        idx += 1;
    }
    if idx == 0 {
        format!("{bytes} B")
    } else {
        format!("{val:.2} {}", units[idx])
    }
}

fn is_english(lang: &str) -> bool {
    lang.trim().to_ascii_lowercase().starts_with("en")
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ManifestFrameEntry {
    index: u32,
    file_name: String,
    relative_path: String,
    timestamp_seconds: f64,
    timestamp_formatted: String,
    width: u32,
    height: u32,
    source: FrameSource,
    important: bool,
    description: String,
    notes: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    change_reason: Option<ChangeReason>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ContextManifest<'a> {
    schema_version: &'static str,
    generator: &'static str,
    language: &'a str,
    template_id: &'a str,
    title: &'a str,
    objective: &'a str,
    general_description: &'a str,
    instructions: &'a str,
    additional_info: &'a str,
    video: ManifestVideo<'a>,
    export_settings: ManifestExportSettings,
    frames: &'a [ManifestFrameEntry],
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ManifestVideo<'a> {
    file_name: &'a str,
    extension: &'a str,
    file_size_bytes: u64,
    duration_seconds: f64,
    duration_formatted: String,
    width: u32,
    height: u32,
    fps: f64,
    codec: &'a str,
    format_name: &'a str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ManifestExportSettings {
    resolution: ResolutionPreset,
    output_format: OutputImageFormat,
    quality: u8,
    total_frames: u32,
}

fn build_manifest_entries(request: &ContextExportRequest) -> Vec<ManifestFrameEntry> {
    let ext = request.output_format.extension();
    request
        .frames
        .iter()
        .enumerate()
        .map(|(i, frame)| {
            let index = (i as u32) + 1;
            let file_name = format!(
                "frame_{index:03}_{}.{ext}",
                format_ts_filename(frame.timestamp_seconds)
            );
            let (out_w, out_h) =
                compute_output_dimensions(frame.width, frame.height, request.resolution);
            ManifestFrameEntry {
                index,
                relative_path: format!("frames/{file_name}"),
                file_name,
                timestamp_seconds: (frame.timestamp_seconds * 1000.0).round() / 1000.0,
                timestamp_formatted: format_ts_display(frame.timestamp_seconds),
                width: out_w,
                height: out_h,
                source: frame.source.clone(),
                important: frame.important,
                description: frame.description.trim().to_string(),
                notes: frame.notes.trim().to_string(),
                change_reason: frame.change_reason,
            }
        })
        .collect()
}

fn build_readme_md(request: &ContextExportRequest, entries: &[ManifestFrameEntry]) -> String {
    let en = is_english(&request.language);
    let title = if request.title.trim().is_empty() {
        if en {
            "AI Visual Context"
        } else {
            "Contexto Visual para IA"
        }
    } else {
        request.title.trim()
    };

    if en {
        format!(
            "# {title}\n\n\
            Visual context package generated locally by **ExtraiFrame** (100% offline).\n\n\
            ## Package Contents\n\n\
            - `contexto.md` — Full chronological visual context with relative links to every frame.\n\
            - `instrucoes.txt` — Ready-to-paste prompt instructions for any AI tool (Antigravity, Codex, Claude, ChatGPT, Gemini).\n\
            - `manifesto.json` — Structured metadata for automated tooling or scripts.\n\
            - `frames/` — {count} chronologically ordered images (`{fmt}`).\n\n\
            ## How to Use with AI Tools\n\n\
            1. Open `instrucoes.txt` or `contexto.md` and provide it alongside the images inside `frames/`.\n\
            2. In coding agents with local workspace access, point the agent directly to `contexto.md`.\n\
            3. All paths inside this package are relative and contain no host-specific personal paths.\n",
            count = entries.len(),
            fmt = request.output_format.extension().to_uppercase(),
        )
    } else {
        format!(
            "# {title}\n\n\
            Pacote de contexto visual gerado localmente pelo **ExtraiFrame** (100% offline).\n\n\
            ## Conteúdo do Pacote\n\n\
            - `contexto.md` — Contexto visual cronológico completo com referências relativas para cada frame.\n\
            - `instrucoes.txt` — Instruções prontas para colar em qualquer ferramenta de IA (Antigravity, Codex, Claude, ChatGPT, Gemini).\n\
            - `manifesto.json` — Metadados estruturados em JSON sobre vídeo, frames e anotações.\n\
            - `frames/` — {count} imagens organizadas cronologicamente (`{fmt}`).\n\n\
            ## Como Usar com Ferramentas de IA\n\n\
            1. Envie o conteúdo de `instrucoes.txt` ou `contexto.md` junto com as imagens da pasta `frames/`.\n\
            2. Em agentes de código com acesso ao projeto local, aponte diretamente para `contexto.md`.\n\
            3. Todos os caminhos neste pacote são relativos e não incluem caminhos absolutos ou dados pessoais do computador.\n",
            count = entries.len(),
            fmt = request.output_format.extension().to_uppercase(),
        )
    }
}

fn build_contexto_md(request: &ContextExportRequest, entries: &[ManifestFrameEntry]) -> String {
    let en = is_english(&request.language);
    let mut out = String::new();

    let title = if request.title.trim().is_empty() {
        if en {
            "AI Visual Context"
        } else {
            "Contexto Visual para IA"
        }
    } else {
        request.title.trim()
    };

    out.push_str(&format!("# {title}\n\n"));

    if !request.objective.trim().is_empty() {
        out.push_str(if en {
            "## Analysis Objective\n\n"
        } else {
            "## Objetivo da Análise\n\n"
        });
        out.push_str(request.objective.trim());
        out.push_str("\n\n");
    }

    out.push_str(if en {
        "## Source Video Information\n\n"
    } else {
        "## Informações do Vídeo\n\n"
    });
    if en {
        out.push_str(&format!(
            "- **File**: `{}`\n- **Duration**: `{}`\n- **Resolution**: `{}x{}`\n- **FPS**: `{:.2}`\n- **Codec**: `{}`\n- **Format**: `{}`\n- **Original Size**: `{}`\n- **Selected Frames**: `{}`\n\n",
            request.video.file_name,
            format_ts_display(request.video.duration_seconds),
            request.video.width,
            request.video.height,
            request.video.fps,
            request.video.codec,
            request.video.extension.to_uppercase(),
            format_size_human(request.video.file_size_bytes),
            entries.len()
        ));
    } else {
        out.push_str(&format!(
            "- **Arquivo**: `{}`\n- **Duração**: `{}`\n- **Resolução**: `{}x{}`\n- **FPS**: `{:.2}`\n- **Codec**: `{}`\n- **Formato**: `{}`\n- **Tamanho original**: `{}`\n- **Frames selecionados**: `{}`\n\n",
            request.video.file_name,
            format_ts_display(request.video.duration_seconds),
            request.video.width,
            request.video.height,
            request.video.fps,
            request.video.codec,
            request.video.extension.to_uppercase(),
            format_size_human(request.video.file_size_bytes),
            entries.len()
        ));
    }

    if !request.general_description.trim().is_empty() {
        out.push_str(if en {
            "## General Description\n\n"
        } else {
            "## Descrição Geral\n\n"
        });
        out.push_str(request.general_description.trim());
        out.push_str("\n\n");
    }

    if !request.instructions.trim().is_empty() {
        out.push_str(if en {
            "## Instructions for the AI\n\n"
        } else {
            "## Instruções para a Inteligência Artificial\n\n"
        });
        out.push_str(request.instructions.trim());
        out.push_str("\n\n");
    }

    if !request.additional_info.trim().is_empty() {
        out.push_str(if en {
            "## Additional Context\n\n"
        } else {
            "## Informações Complementares\n\n"
        });
        out.push_str(request.additional_info.trim());
        out.push_str("\n\n");
    }

    out.push_str(if en {
        "## Chronological Frame Sequence\n\n"
    } else {
        "## Sequência Cronológica de Frames\n\n"
    });

    for entry in entries {
        let star = if entry.important {
            if en {
                " [IMPORTANT]"
            } else {
                " [IMPORTANTE]"
            }
        } else {
            ""
        };
        out.push_str(&format!(
            "### Frame {:03} — `{}`{star}\n\n",
            entry.index, entry.timestamp_formatted
        ));
        out.push_str(&format!(
            "![Frame {:03} ({})]({})\n\n",
            entry.index, entry.timestamp_formatted, entry.relative_path
        ));

        if !entry.description.is_empty() {
            out.push_str(if en {
                "- **Description**: "
            } else {
                "- **Descrição**: "
            });
            out.push_str(&entry.description);
            out.push('\n');
        }
        if !entry.notes.is_empty() {
            out.push_str(if en {
                "- **Notes**: "
            } else {
                "- **Observações**: "
            });
            out.push_str(&entry.notes);
            out.push('\n');
        }
        out.push_str(&format!(
            "- **{}**: `{}` ({}×{})\n\n",
            if en { "File" } else { "Arquivo" },
            entry.relative_path,
            entry.width,
            entry.height
        ));
    }

    out
}

fn build_instrucoes_txt(request: &ContextExportRequest, entries: &[ManifestFrameEntry]) -> String {
    let en = is_english(&request.language);
    let mut out = String::new();

    let title = if request.title.trim().is_empty() {
        if en {
            "AI Visual Context"
        } else {
            "Contexto Visual para IA"
        }
    } else {
        request.title.trim()
    };

    out.push_str(&format!("{title}\n"));
    out.push_str(&"=".repeat(title.chars().count().clamp(12, 72)));
    out.push_str("\n\n");

    if !request.objective.trim().is_empty() {
        out.push_str(if en { "OBJECTIVE:\n" } else { "OBJETIVO:\n" });
        out.push_str(request.objective.trim());
        out.push_str("\n\n");
    }

    if !request.general_description.trim().is_empty() {
        out.push_str(if en {
            "CONTEXT:\n"
        } else {
            "CONTEXTO GERAL:\n"
        });
        out.push_str(request.general_description.trim());
        out.push_str("\n\n");
    }

    if !request.instructions.trim().is_empty() {
        out.push_str(if en {
            "INSTRUCTIONS:\n"
        } else {
            "INSTRUÇÕES PARA A IA:\n"
        });
        out.push_str(request.instructions.trim());
        out.push_str("\n\n");
    }

    if !request.additional_info.trim().is_empty() {
        out.push_str(if en {
            "ADDITIONAL INFORMATION:\n"
        } else {
            "INFORMAÇÕES COMPLEMENTARES:\n"
        });
        out.push_str(request.additional_info.trim());
        out.push_str("\n\n");
    }

    out.push_str(if en {
        "ATTACHED FRAMES (CHRONOLOGICAL ORDER):\n"
    } else {
        "FRAMES ANEXADOS (ORDEM CRONOLÓGICA):\n"
    });

    for entry in entries {
        let marker = if entry.important {
            if en {
                " [IMPORTANT]"
            } else {
                " [IMPORTANTE]"
            }
        } else {
            ""
        };
        out.push_str(&format!(
            "{:02}. {} ({}){}",
            entry.index, entry.file_name, entry.timestamp_formatted, marker
        ));
        if !entry.description.is_empty() {
            out.push_str(&format!(" — {}", entry.description));
        }
        if !entry.notes.is_empty() {
            out.push_str(&format!(" | {}", entry.notes));
        }
        out.push('\n');
    }

    out
}

fn build_manifesto_json(
    request: &ContextExportRequest,
    entries: &[ManifestFrameEntry],
) -> Result<String, ContextExportError> {
    let manifest = ContextManifest {
        schema_version: "1.0",
        generator: "ExtraiFrame",
        language: &request.language,
        template_id: &request.template_id,
        title: request.title.trim(),
        objective: request.objective.trim(),
        general_description: request.general_description.trim(),
        instructions: request.instructions.trim(),
        additional_info: request.additional_info.trim(),
        video: ManifestVideo {
            file_name: &request.video.file_name,
            extension: &request.video.extension,
            file_size_bytes: request.video.file_size_bytes,
            duration_seconds: request.video.duration_seconds,
            duration_formatted: format_ts_display(request.video.duration_seconds),
            width: request.video.width,
            height: request.video.height,
            fps: request.video.fps,
            codec: &request.video.codec,
            format_name: &request.video.format_name,
        },
        export_settings: ManifestExportSettings {
            resolution: request.resolution,
            output_format: request.output_format,
            quality: request.quality.clamp(1, 100),
            total_frames: entries.len() as u32,
        },
        frames: entries,
    };

    Ok(serde_json::to_string_pretty(&manifest)?)
}

fn export_single_frame_image(
    source_frame: &ContextFrameInput,
    dest_path: &Path,
    resolution: ResolutionPreset,
    output_format: OutputImageFormat,
    quality: u8,
    config: &MediaToolsConfig,
) -> Result<u64, ContextExportError> {
    let src = Path::new(&source_frame.file_path);
    if !src.exists() || !src.is_file() {
        return Err(ContextExportError::SourceFrameMissing(
            source_frame.file_path.clone(),
        ));
    }

    let src_ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let target_ext = output_format.extension();
    let needs_resize = resolution
        .max_height()
        .is_some_and(|max_h| source_frame.height > max_h);

    if !needs_resize && src_ext == target_ext {
        fs::copy(src, dest_path)?;
        return Ok(fs::metadata(dest_path)?.len());
    }

    let ffmpeg = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref())
        .map_err(ContextExportError::FfmpegUnavailable)?;

    let mut cmd = create_secure_command(&ffmpeg.path);
    cmd.args(["-hide_banner", "-loglevel", "error", "-y", "-i"])
        .arg(src);

    if let Some(max_h) = resolution.max_height() {
        cmd.args(["-vf", &format!("scale=-2:'min({max_h},ih)'")]);
    }

    let q = quality.clamp(1, 100);
    match output_format {
        OutputImageFormat::Png => {
            cmd.args(["-compression_level", "6"]);
        }
        OutputImageFormat::Jpg => {
            let qscale = 2 + ((100 - u32::from(q)) * 29) / 99;
            cmd.args([
                "-c:v",
                "mjpeg",
                "-strict",
                "unofficial",
                "-q:v",
                &qscale.to_string(),
            ]);
        }
        OutputImageFormat::Webp => {
            cmd.args(["-c:v", "libwebp", "-quality", &q.to_string()]);
        }
    }

    cmd.args(["-frames:v", "1"]).arg(dest_path);

    let output = cmd
        .output()
        .map_err(|e| ContextExportError::ImageTranscodeFailed(e.to_string()))?;

    if !output.status.success() || !dest_path.exists() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(ContextExportError::ImageTranscodeFailed(stderr));
    }

    Ok(fs::metadata(dest_path)?.len())
}

pub fn export_ai_context(
    request: &ContextExportRequest,
    config: &MediaToolsConfig,
) -> Result<ContextExportResult, ContextExportError> {
    let dest_trimmed = request.destination_path.trim();
    if dest_trimmed.is_empty() {
        return Err(ContextExportError::InvalidDestination(
            "EMPTY_DESTINATION".to_string(),
        ));
    }
    if request.frames.is_empty() {
        return Err(ContextExportError::NoFramesSelected);
    }

    let entries = build_manifest_entries(request);
    let readme_md = build_readme_md(request, &entries);
    let contexto_md = build_contexto_md(request, &entries);
    let instrucoes_txt = build_instrucoes_txt(request, &entries);
    let manifesto_json = build_manifesto_json(request, &entries)?;
    let folder_slug = sanitize_folder_slug(&request.title);

    match request.kind {
        ContextExportKind::MarkdownOnly => {
            let target = PathBuf::from(dest_trimmed);
            if target.exists() && !request.overwrite {
                return Err(ContextExportError::TargetAlreadyExists(
                    target.to_string_lossy().to_string(),
                ));
            }
            if let Some(parent) = target.parent() {
                if !parent.as_os_str().is_empty() {
                    fs::create_dir_all(parent)?;
                }
            }
            fs::write(&target, contexto_md.as_bytes())?;
            let bytes = fs::metadata(&target)?.len();
            Ok(ContextExportResult {
                output_path: target.to_string_lossy().to_string(),
                kind: ContextExportKind::MarkdownOnly,
                exported_frames: entries.len() as u32,
                total_bytes: bytes,
                files_written: vec![target
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("contexto.md")
                    .to_string()],
            })
        }
        ContextExportKind::JsonOnly => {
            let target = PathBuf::from(dest_trimmed);
            if target.exists() && !request.overwrite {
                return Err(ContextExportError::TargetAlreadyExists(
                    target.to_string_lossy().to_string(),
                ));
            }
            if let Some(parent) = target.parent() {
                if !parent.as_os_str().is_empty() {
                    fs::create_dir_all(parent)?;
                }
            }
            fs::write(&target, manifesto_json.as_bytes())?;
            let bytes = fs::metadata(&target)?.len();
            Ok(ContextExportResult {
                output_path: target.to_string_lossy().to_string(),
                kind: ContextExportKind::JsonOnly,
                exported_frames: entries.len() as u32,
                total_bytes: bytes,
                files_written: vec![target
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("manifesto.json")
                    .to_string()],
            })
        }
        ContextExportKind::Folder => {
            let base_dir = PathBuf::from(dest_trimmed);
            let package_dir = base_dir.join(&folder_slug);
            if package_dir.exists() && !request.overwrite {
                return Err(ContextExportError::TargetAlreadyExists(
                    package_dir.to_string_lossy().to_string(),
                ));
            }
            if package_dir.exists() {
                fs::remove_dir_all(&package_dir)?;
            }

            let frames_dir = package_dir.join("frames");
            fs::create_dir_all(&frames_dir)?;

            let mut total_bytes: u64 = 0;
            let mut files_written = vec![
                "README.md".to_string(),
                "contexto.md".to_string(),
                "instrucoes.txt".to_string(),
                "manifesto.json".to_string(),
            ];

            for (name, content) in [
                ("README.md", readme_md.as_bytes()),
                ("contexto.md", contexto_md.as_bytes()),
                ("instrucoes.txt", instrucoes_txt.as_bytes()),
                ("manifesto.json", manifesto_json.as_bytes()),
            ] {
                let p = package_dir.join(name);
                fs::write(&p, content)?;
                total_bytes = total_bytes.saturating_add(content.len() as u64);
            }

            for (src_frame, entry) in request.frames.iter().zip(entries.iter()) {
                let out_frame = frames_dir.join(&entry.file_name);
                let frame_bytes = export_single_frame_image(
                    src_frame,
                    &out_frame,
                    request.resolution,
                    request.output_format,
                    request.quality,
                    config,
                )?;
                total_bytes = total_bytes.saturating_add(frame_bytes);
                files_written.push(entry.relative_path.clone());
            }

            if request.include_mosaic {
                if let Ok(mosaic_bytes) = render_ai_context_mosaic_jpeg(
                    &request.frames,
                    &request.title,
                    &request.language,
                    request.quality,
                ) {
                    fs::write(package_dir.join("mosaico.jpg"), &mosaic_bytes)?;
                    total_bytes = total_bytes.saturating_add(mosaic_bytes.len() as u64);
                    files_written.push("mosaico.jpg".to_string());
                }
            }

            Ok(ContextExportResult {
                output_path: package_dir.to_string_lossy().to_string(),
                kind: ContextExportKind::Folder,
                exported_frames: entries.len() as u32,
                total_bytes,
                files_written,
            })
        }
        ContextExportKind::Zip => {
            let mut zip_path = PathBuf::from(dest_trimmed);
            if zip_path
                .extension()
                .and_then(|e| e.to_str())
                .map(|s| s.to_ascii_lowercase())
                .as_deref()
                != Some("zip")
            {
                zip_path.set_extension("zip");
            }
            if zip_path.exists() && !request.overwrite {
                return Err(ContextExportError::TargetAlreadyExists(
                    zip_path.to_string_lossy().to_string(),
                ));
            }
            if let Some(parent) = zip_path.parent() {
                if !parent.as_os_str().is_empty() {
                    fs::create_dir_all(parent)?;
                }
            }

            let stage_dir = std::env::temp_dir()
                .join("extraiframe_zip_stage")
                .join(uuid::Uuid::new_v4().to_string());
            fs::create_dir_all(&stage_dir)?;

            let zip_result = (|| -> Result<ContextExportResult, ContextExportError> {
                let file = File::create(&zip_path)?;
                let mut writer = ZipWriter::new(file);
                let text_opts =
                    SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
                let image_opts =
                    SimpleFileOptions::default().compression_method(CompressionMethod::Stored);

                let mut files_written = Vec::new();
                for (name, content) in [
                    ("README.md", readme_md.as_bytes()),
                    ("contexto.md", contexto_md.as_bytes()),
                    ("instrucoes.txt", instrucoes_txt.as_bytes()),
                    ("manifesto.json", manifesto_json.as_bytes()),
                ] {
                    let archive_entry = format!("{folder_slug}/{name}");
                    writer.start_file(&archive_entry, text_opts)?;
                    writer.write_all(content)?;
                    files_written.push(name.to_string());
                }

                for (src_frame, entry) in request.frames.iter().zip(entries.iter()) {
                    let staged = stage_dir.join(&entry.file_name);
                    export_single_frame_image(
                        src_frame,
                        &staged,
                        request.resolution,
                        request.output_format,
                        request.quality,
                        config,
                    )?;
                    let bytes = fs::read(&staged)?;
                    let archive_entry = format!("{folder_slug}/{}", entry.relative_path);
                    writer.start_file(&archive_entry, image_opts)?;
                    writer.write_all(&bytes)?;
                    files_written.push(entry.relative_path.clone());
                }

                if request.include_mosaic {
                    if let Ok(mosaic_bytes) = render_ai_context_mosaic_jpeg(
                        &request.frames,
                        &request.title,
                        &request.language,
                        request.quality,
                    ) {
                        let archive_entry = format!("{folder_slug}/mosaico.jpg");
                        writer.start_file(&archive_entry, image_opts)?;
                        writer.write_all(&mosaic_bytes)?;
                        files_written.push("mosaico.jpg".to_string());
                    }
                }

                writer.finish()?;
                let total_bytes = fs::metadata(&zip_path)?.len();
                Ok(ContextExportResult {
                    output_path: zip_path.to_string_lossy().to_string(),
                    kind: ContextExportKind::Zip,
                    exported_frames: entries.len() as u32,
                    total_bytes,
                    files_written,
                })
            })();

            let _ = fs::remove_dir_all(&stage_dir);
            zip_result
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::ContextVideoSummary;
    use zip::ZipArchive;

    fn make_sample_request(
        kind: ContextExportKind,
        destination_path: String,
        frame_path: String,
        overwrite: bool,
    ) -> ContextExportRequest {
        ContextExportRequest {
            kind,
            destination_path,
            overwrite,
            language: "pt-BR".to_string(),
            template_id: "bugReport".to_string(),
            title: "Erro no Checkout & Pagamento".to_string(),
            objective: "Identificar causa visual do botão desabilitado".to_string(),
            general_description: "Fluxo completo de compra no app.".to_string(),
            instructions: "Analise os frames cronologicamente e indique causas prováveis."
                .to_string(),
            additional_info: "Ambiente Windows 11, resolução 1920x1080.".to_string(),
            video: ContextVideoSummary {
                file_name: "checkout-bug.mp4".to_string(),
                extension: "mp4".to_string(),
                file_size_bytes: 2_400_000,
                duration_seconds: 12.5,
                width: 640,
                height: 360,
                fps: 30.0,
                codec: "h264".to_string(),
                format_name: "mp4".to_string(),
            },
            frames: vec![ContextFrameInput {
                file_path: frame_path,
                timestamp_seconds: 5.25,
                width: 640,
                height: 360,
                source: FrameSource::Smart,
                important: true,
                description: "Modal de erro visível".to_string(),
                notes: "Botão confirmar permanece bloqueado".to_string(),
                change_reason: Some(ChangeReason::RegionChange),
            }],
            resolution: ResolutionPreset::Original,
            output_format: OutputImageFormat::Png,
            quality: 90,
            include_mosaic: false,
        }
    }

    #[test]
    fn sanitizes_slugs_against_traversal_and_reserved_names() {
        assert_eq!(
            sanitize_folder_slug("Erro no Checkout & Pagamento!"),
            "contexto-erro-no-checkout-pagamento"
        );
        assert_eq!(sanitize_folder_slug("../../CON"), "contexto-ia");
        assert_eq!(
            sanitize_folder_slug("../../fluxo/login"),
            "contexto-fluxo-login"
        );
        assert_eq!(sanitize_folder_slug("CON"), "contexto-ia");
        assert_eq!(sanitize_folder_slug("   "), "contexto-ia");
    }

    #[test]
    fn exports_folder_and_zip_without_leaking_host_paths_and_enforces_overwrite_guard() {
        let test_root = std::env::temp_dir()
            .join("extraiframe_ctx_export_test")
            .join(uuid::Uuid::new_v4().to_string());
        fs::create_dir_all(&test_root).expect("create test root");

        // Create a real tiny valid PNG file in a private-looking path
        let secret_dir = test_root.join("SecretUserPath_DoNotLeak");
        fs::create_dir_all(&secret_dir).expect("create secret dir");
        let fake_png = secret_dir.join("frame_src.png");
        fs::write(&fake_png, b"\x89PNG\r\n\x1a\nplaceholder_png_bytes").expect("write png");

        let config = MediaToolsConfig::default();

        // 1. Export to folder
        let folder_req = make_sample_request(
            ContextExportKind::Folder,
            test_root.to_string_lossy().to_string(),
            fake_png.to_string_lossy().to_string(),
            false,
        );
        let folder_res = export_ai_context(&folder_req, &config).expect("folder export");
        assert_eq!(folder_res.exported_frames, 1);

        let pkg_dir = PathBuf::from(&folder_res.output_path);
        assert!(pkg_dir.join("README.md").exists());
        assert!(pkg_dir.join("contexto.md").exists());
        assert!(pkg_dir.join("instrucoes.txt").exists());
        assert!(pkg_dir.join("manifesto.json").exists());
        assert!(pkg_dir
            .join("frames")
            .join("frame_001_00-00-05.png")
            .exists());

        // Privacy check: zero host absolute paths leaked in any text artifact!
        for file_name in [
            "README.md",
            "contexto.md",
            "instrucoes.txt",
            "manifesto.json",
        ] {
            let content = fs::read_to_string(pkg_dir.join(file_name)).expect("read artifact");
            assert!(
                !content.contains("SecretUserPath_DoNotLeak"),
                "host path leaked in {file_name}"
            );
            assert!(
                !content.contains(&test_root.to_string_lossy().to_string()),
                "root host path leaked in {file_name}"
            );
        }

        // Verify relative image link inside contexto.md
        let ctx_md = fs::read_to_string(pkg_dir.join("contexto.md")).expect("read contexto.md");
        assert!(ctx_md.contains("frames/frame_001_00-00-05.png"));
        assert!(ctx_md.contains("[IMPORTANTE]"));

        // Overwrite protection check
        let dup_err = export_ai_context(&folder_req, &config);
        assert!(matches!(
            dup_err,
            Err(ContextExportError::TargetAlreadyExists(_))
        ));

        let mut overwrite_req = folder_req.clone();
        overwrite_req.overwrite = true;
        assert!(export_ai_context(&overwrite_req, &config).is_ok());

        // 2. Export to ZIP in English (independent of UI language)
        let zip_target = test_root.join("ai_bundle.zip");
        let mut zip_req = make_sample_request(
            ContextExportKind::Zip,
            zip_target.to_string_lossy().to_string(),
            fake_png.to_string_lossy().to_string(),
            false,
        );
        zip_req.language = "en-US".to_string();
        let zip_res = export_ai_context(&zip_req, &config).expect("zip export");
        assert!(Path::new(&zip_res.output_path).exists());

        let zip_file = File::open(&zip_res.output_path).expect("open zip");
        let mut archive = ZipArchive::new(zip_file).expect("parse zip");
        assert_eq!(archive.len(), 5);
        let mut md_in_zip = String::new();
        {
            use std::io::Read;
            let mut entry = archive
                .by_name("contexto-erro-no-checkout-pagamento/contexto.md")
                .expect("contexto.md inside zip");
            entry.read_to_string(&mut md_in_zip).expect("read zip md");
        }
        assert!(md_in_zip.contains("## Analysis Objective"));
        assert!(md_in_zip.contains("[IMPORTANT]"));
        assert!(!md_in_zip.contains("SecretUserPath_DoNotLeak"));

        let _ = fs::remove_dir_all(&test_root);
    }
}
