use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};
use thiserror::Error;
use uuid::Uuid;

use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::engine::probe::{probe_video, ProbeError};
use crate::engine::smart_vision::{
    recommended_analysis_fps, SelectedSmartCandidate, SmartCandidateSelector, ANALYSIS_HEIGHT,
    ANALYSIS_WIDTH, FRAME_BYTE_LEN,
};
use crate::types::{
    CapturedFrame, ChangeReason, ExtractionEstimate, ExtractionMode, ExtractionPhase,
    ExtractionProgressEvent, ExtractionRequest, ExtractionResult, FrameSource, MediaToolsConfig,
    OutputImageFormat, RangeSubMode, ResolutionPreset, SmartExtractionOptions,
    SmartExtractionStats, VideoMetadata,
};
use crate::workspace::session::{
    build_frame_file_name_with_ext, build_thumb_file_name, SessionError, SessionManager,
};

const HIGH_VOLUME_FRAME_THRESHOLD: u32 = 300;
const HIGH_VOLUME_BYTES_THRESHOLD: u64 = 500 * 1024 * 1024;
const ESTIMATED_THUMB_BYTES: u64 = 18 * 1024;
const MAX_FAST_SEEK_COUNT: u32 = 80;

#[derive(Debug, Error)]
pub enum ExtractionError {
    #[error("PROBE_FAILED:{0}")]
    Probe(#[from] ProbeError),
    #[error("SESSION_ERROR:{0}")]
    Session(#[from] SessionError),
    #[error("FFMPEG_UNAVAILABLE:{0}")]
    FfmpegUnavailable(String),
    #[error("INVALID_PARAMETERS:{0}")]
    InvalidParameters(String),
    #[error("EXTRACTION_CANCELLED")]
    Cancelled,
    #[error("EXTRACTION_IO_ERROR:{0}")]
    Io(#[from] std::io::Error),
    #[error("EXTRACTION_FAILED:{0}")]
    ExecutionFailed(String),
}

pub fn compute_output_dimensions(
    width: u32,
    height: u32,
    resolution: ResolutionPreset,
) -> (u32, u32) {
    let Some(max_h) = resolution.max_height() else {
        return (width, height);
    };
    if height == 0 || height <= max_h {
        return (width, height);
    }

    let scaled_w = ((u64::from(width) * u64::from(max_h)) / u64::from(height)) as u32;
    let even_w = (scaled_w & !1).max(2);
    (even_w, max_h)
}

fn resolve_time_window(
    metadata: &VideoMetadata,
    request: &ExtractionRequest,
) -> Result<(f64, f64), ExtractionError> {
    let duration = metadata.duration_seconds.max(0.0);
    if duration <= 0.0 {
        return Err(ExtractionError::InvalidParameters(
            "ZERO_DURATION_VIDEO".to_string(),
        ));
    }

    if request.mode == ExtractionMode::Range {
        let start = request.range_start.unwrap_or(0.0).clamp(0.0, duration);
        let end = request.range_end.unwrap_or(duration).clamp(0.0, duration);
        if end <= start {
            return Err(ExtractionError::InvalidParameters(
                "INVALID_TIME_RANGE".to_string(),
            ));
        }
        Ok((start, end))
    } else {
        Ok((0.0, duration))
    }
}

fn resolve_effective_sub_mode(request: &ExtractionRequest) -> RangeSubMode {
    match request.mode {
        ExtractionMode::Full => RangeSubMode::Full,
        ExtractionMode::Interval => RangeSubMode::Interval,
        ExtractionMode::Count => RangeSubMode::Count,
        ExtractionMode::Range => request.range_sub_mode.unwrap_or(RangeSubMode::Interval),
        ExtractionMode::Smart => RangeSubMode::Interval,
    }
}

fn frame_source_for_mode(mode: ExtractionMode) -> FrameSource {
    match mode {
        ExtractionMode::Smart => FrameSource::Smart,
        ExtractionMode::Full => FrameSource::Full,
        ExtractionMode::Interval => FrameSource::Interval,
        ExtractionMode::Count => FrameSource::Count,
        ExtractionMode::Range => FrameSource::Range,
    }
}

pub fn estimate_extraction(
    metadata: &VideoMetadata,
    request: &ExtractionRequest,
) -> Result<ExtractionEstimate, ExtractionError> {
    let (start, end) = resolve_time_window(metadata, request)?;
    let effective_duration = (end - start).max(0.001);

    let (estimated_frames, is_full_mode) = if request.mode == ExtractionMode::Smart {
        let opts = request.smart_options.clone().unwrap_or_default();
        let max_frames = opts.max_frames.clamp(1, 500);
        let step = opts.min_interval_seconds.max(0.4);
        let upper_bound = ((effective_duration / step).floor() as u32)
            .saturating_add(1)
            .max(1);
        (upper_bound.min(max_frames), false)
    } else {
        let sub_mode = resolve_effective_sub_mode(request);
        let count = match sub_mode {
            RangeSubMode::Full => {
                let fps = if metadata.fps > 0.0 {
                    metadata.fps
                } else {
                    30.0
                };
                ((effective_duration * fps).ceil() as u32).max(1)
            }
            RangeSubMode::Interval => {
                let interval = request.interval_seconds.unwrap_or(1.0);
                if !interval.is_finite() || interval <= 0.0 {
                    return Err(ExtractionError::InvalidParameters(
                        "INVALID_INTERVAL".to_string(),
                    ));
                }
                ((effective_duration / interval).floor() as u32)
                    .saturating_add(1)
                    .max(1)
            }
            RangeSubMode::Count => {
                let count = request.frame_count.unwrap_or(10);
                if count == 0 {
                    return Err(ExtractionError::InvalidParameters(
                        "INVALID_FRAME_COUNT".to_string(),
                    ));
                }
                count.min(5000)
            }
        };
        (count, sub_mode == RangeSubMode::Full)
    };

    let (out_w, out_h) =
        compute_output_dimensions(metadata.width, metadata.height, request.resolution);
    let pixels = (u64::from(out_w.max(1)) * u64::from(out_h.max(1))) as f64;
    let quality_norm = f64::from(request.quality.clamp(1, 100)) / 100.0;

    let bytes_per_pixel = match request.output_format {
        OutputImageFormat::Png => 0.45,
        OutputImageFormat::Jpg => 0.04 + quality_norm * 0.16,
        OutputImageFormat::Webp => 0.03 + quality_norm * 0.11,
    };

    let bytes_per_frame = (pixels * bytes_per_pixel).round() as u64 + ESTIMATED_THUMB_BYTES;
    let estimated_disk_bytes = bytes_per_frame.saturating_mul(u64::from(estimated_frames));

    let is_high_volume = estimated_frames >= HIGH_VOLUME_FRAME_THRESHOLD
        || estimated_disk_bytes >= HIGH_VOLUME_BYTES_THRESHOLD;
    let requires_confirmation = is_full_mode || is_high_volume;

    Ok(ExtractionEstimate {
        estimated_frames,
        estimated_disk_bytes,
        effective_duration_seconds: (effective_duration * 1000.0).round() / 1000.0,
        output_width: out_w,
        output_height: out_h,
        is_high_volume,
        requires_confirmation,
    })
}

pub fn estimate_extraction_from_path(
    request: &ExtractionRequest,
    config: &MediaToolsConfig,
) -> Result<ExtractionEstimate, ExtractionError> {
    let metadata = probe_video(&request.file_path, config)?;
    estimate_extraction(&metadata, request)
}

pub fn parse_showinfo_pts_time(line: &str) -> Option<f64> {
    if !line.contains("pts_time:") {
        return None;
    }
    let after = line.split("pts_time:").nth(1)?;
    let token = after.split_whitespace().next()?;
    token.parse::<f64>().ok().filter(|v| v.is_finite())
}

fn quality_args_for_format(format: OutputImageFormat, quality: u8) -> Vec<String> {
    let q = quality.clamp(1, 100);
    match format {
        OutputImageFormat::Png => vec!["-compression_level".to_string(), "6".to_string()],
        OutputImageFormat::Jpg => {
            // FFmpeg mjpeg scale: 2 (best) .. 31 (lowest).
            let qscale = 2 + ((100 - u32::from(q)) * 29) / 99;
            vec![
                "-c:v".to_string(),
                "mjpeg".to_string(),
                "-strict".to_string(),
                "unofficial".to_string(),
                "-q:v".to_string(),
                qscale.to_string(),
            ]
        }
        OutputImageFormat::Webp => vec![
            "-c:v".to_string(),
            "libwebp".to_string(),
            "-quality".to_string(),
            q.to_string(),
        ],
    }
}

fn build_scale_filter(resolution: ResolutionPreset) -> Option<String> {
    resolution
        .max_height()
        .map(|h| format!("scale=-2:'min({h},ih)'"))
}

fn estimate_remaining_ms(elapsed_ms: u64, fraction_done: f64) -> Option<u64> {
    if fraction_done < 0.02 || fraction_done >= 1.0 || elapsed_ms < 150 {
        return None;
    }
    let total_est = (elapsed_ms as f64) / fraction_done;
    let remaining = (total_est - elapsed_ms as f64).max(0.0);
    Some(remaining.round() as u64)
}

fn safe_end_margin(fps: f64) -> f64 {
    if fps > 0.0 {
        (1.5 / fps).max(0.05)
    } else {
        0.08
    }
}

fn compute_distributed_timestamps(
    start: f64,
    end: f64,
    duration: f64,
    fps: f64,
    count: u32,
) -> Vec<f64> {
    let frame_margin = safe_end_margin(fps);
    let safe_max = if duration > frame_margin * 2.0 {
        (duration - frame_margin).max(0.0)
    } else {
        (duration * 0.9).max(0.0)
    };
    let clamped_start = start.clamp(0.0, safe_max);
    let clamped_end = end.clamp(clamped_start, safe_max);

    if count <= 1 {
        let mid = (clamped_start + clamped_end) * 0.5;
        return vec![(mid * 1000.0).round() / 1000.0];
    }

    let span = clamped_end - clamped_start;
    let denom = f64::from(count - 1);
    (0..count)
        .map(|idx| {
            let ts = clamped_start + (span * f64::from(idx)) / denom;
            (ts.clamp(0.0, safe_max) * 1000.0).round() / 1000.0
        })
        .collect()
}

struct TargetTimestamp {
    seconds: f64,
    change_score: Option<f64>,
    change_reason: Option<ChangeReason>,
}

#[allow(clippy::too_many_arguments)]
fn extract_timestamps_with_thumbnails<F>(
    ffmpeg_path: &Path,
    metadata: &VideoMetadata,
    request: &ExtractionRequest,
    estimate: &ExtractionEstimate,
    targets: &[TargetTimestamp],
    job_frames_dir: &Path,
    job_thumbs_dir: &Path,
    cancel_flag: &Arc<AtomicBool>,
    started_at: Instant,
    progress_offset_pct: f64,
    progress_span_pct: f64,
    on_progress: &mut F,
) -> Result<(Vec<CapturedFrame>, u64), ExtractionError>
where
    F: FnMut(ExtractionProgressEvent) + Send,
{
    let ext = request.output_format.extension();
    let quality_args = quality_args_for_format(request.output_format, request.quality);
    let source = frame_source_for_mode(request.mode);

    let mut filter_chain = Vec::new();
    if let Some(scale) = build_scale_filter(request.resolution) {
        filter_chain.push(scale);
    }
    let pre_split = if filter_chain.is_empty() {
        "[0:v]split=2[out_full][out_small];[out_small]scale='min(480,iw)':-2[out_thumb]".to_string()
    } else {
        format!(
            "[0:v]{},split=2[out_full][out_small];[out_small]scale='min(480,iw)':-2[out_thumb]",
            filter_chain.join(",")
        )
    };

    let total_targets = targets.len().max(1) as u32;
    let mut frames = Vec::with_capacity(targets.len());
    let mut total_disk_bytes: u64 = 0;

    for (idx, target) in targets.iter().enumerate() {
        if cancel_flag.load(Ordering::SeqCst) {
            return Err(ExtractionError::Cancelled);
        }

        let seq = (idx as u32) + 1;
        let ts = target.seconds;
        let frame_id = Uuid::new_v4().to_string();
        let display_name = build_frame_file_name_with_ext(seq, ts, ext);
        let thumb_name = build_thumb_file_name(seq, ts);
        let frame_path = job_frames_dir.join(&display_name);
        let thumb_path = job_thumbs_dir.join(&thumb_name);

        let mut cmd = create_secure_command(ffmpeg_path);
        cmd.args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            &format!("{ts:.3}"),
            "-i",
            &metadata.file_path,
            "-filter_complex",
            &pre_split,
            "-map",
            "[out_full]",
            "-frames:v",
            "1",
        ])
        .args(&quality_args)
        .arg(&frame_path)
        .args([
            "-map",
            "[out_thumb]",
            "-frames:v",
            "1",
            "-c:v",
            "mjpeg",
            "-strict",
            "unofficial",
            "-q:v",
            "4",
        ])
        .arg(&thumb_path)
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

        let mut child = cmd
            .spawn()
            .map_err(|e| ExtractionError::ExecutionFailed(e.to_string()))?;

        loop {
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = child.kill();
                let _ = child.wait();
                return Err(ExtractionError::Cancelled);
            }
            match child.try_wait()? {
                Some(status) => {
                    if !status.success() || !frame_path.exists() {
                        let mut err_text = String::new();
                        if let Some(mut stderr) = child.stderr.take() {
                            let _ = stderr.read_to_string(&mut err_text);
                        }
                        return Err(ExtractionError::ExecutionFailed(
                            err_text.trim().to_string(),
                        ));
                    }
                    break;
                }
                None => thread::sleep(Duration::from_millis(20)),
            }
        }

        let frame_bytes = fs::metadata(&frame_path)?.len();
        let final_thumb = if thumb_path.exists() {
            total_disk_bytes = total_disk_bytes.saturating_add(fs::metadata(&thumb_path)?.len());
            thumb_path
        } else {
            frame_path.clone()
        };
        total_disk_bytes = total_disk_bytes.saturating_add(frame_bytes);

        frames.push(CapturedFrame {
            id: frame_id,
            video_id: request.video_id.clone(),
            sequence_number: seq,
            timestamp_seconds: ts,
            file_name: display_name,
            file_path: frame_path.to_string_lossy().to_string(),
            thumbnail_path: final_thumb.to_string_lossy().to_string(),
            width: estimate.output_width,
            height: estimate.output_height,
            source: source.clone(),
            change_score: target.change_score,
            change_reason: target.change_reason,
        });

        let elapsed_ms = started_at.elapsed().as_millis() as u64;
        let step_fraction = f64::from(seq) / f64::from(total_targets);
        let combined_pct = (progress_offset_pct + step_fraction * progress_span_pct).min(99.0);
        on_progress(ExtractionProgressEvent {
            job_id: request.job_id.clone(),
            video_id: request.video_id.clone(),
            phase: ExtractionPhase::Extracting,
            processed_frames: seq,
            estimated_total_frames: total_targets,
            percent: combined_pct,
            elapsed_ms,
            estimated_remaining_ms: estimate_remaining_ms(elapsed_ms, combined_pct / 100.0),
        });
    }

    Ok((frames, total_disk_bytes))
}

#[allow(clippy::too_many_arguments)]
fn run_smart_extraction<F>(
    ffmpeg_path: &Path,
    metadata: &VideoMetadata,
    request: &ExtractionRequest,
    estimate: &ExtractionEstimate,
    job_frames_dir: &Path,
    job_thumbs_dir: &Path,
    cancel_flag: &Arc<AtomicBool>,
    started_at: Instant,
    on_progress: &mut F,
) -> Result<(Vec<CapturedFrame>, u64, SmartExtractionStats), ExtractionError>
where
    F: FnMut(ExtractionProgressEvent) + Send,
{
    let opts: SmartExtractionOptions = request.smart_options.clone().unwrap_or_default();
    let sample_fps = recommended_analysis_fps(metadata.duration_seconds, opts.profile);
    let expected_samples = ((metadata.duration_seconds * sample_fps).ceil() as u32).max(1);
    let safe_max_ts = (metadata.duration_seconds - safe_end_margin(metadata.fps)).max(0.0);

    let filter = format!(
        "fps={sample_fps:.4},scale={ANALYSIS_WIDTH}:{ANALYSIS_HEIGHT}:flags=area,format=gray"
    );

    let mut cmd = create_secure_command(ffmpeg_path);
    cmd.args([
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        &metadata.file_path,
        "-vf",
        &filter,
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
        "pipe:1",
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| ExtractionError::ExecutionFailed(e.to_string()))?;

    let mut stdout = child
        .stdout
        .take()
        .ok_or_else(|| ExtractionError::ExecutionFailed("MISSING_STDOUT_PIPE".to_string()))?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| ExtractionError::ExecutionFailed("MISSING_STDERR_PIPE".to_string()))?;

    let stderr_handle = thread::spawn(move || {
        let mut err_buf = String::new();
        let mut reader = BufReader::new(stderr);
        let _ = reader.read_to_string(&mut err_buf);
        err_buf
    });

    let mut selector = SmartCandidateSelector::new(opts);
    let mut frame_buf = vec![0u8; FRAME_BYTE_LEN];
    let mut sample_index: u32 = 0;
    let mut last_emit = Instant::now() - Duration::from_millis(200);

    loop {
        if cancel_flag.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            let _ = stderr_handle.join();
            return Err(ExtractionError::Cancelled);
        }

        let mut filled = 0usize;
        while filled < FRAME_BYTE_LEN {
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = child.kill();
                let _ = child.wait();
                let _ = stderr_handle.join();
                return Err(ExtractionError::Cancelled);
            }
            match stdout.read(&mut frame_buf[filled..]) {
                Ok(0) => break,
                Ok(n) => filled += n,
                Err(e) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    let _ = stderr_handle.join();
                    return Err(ExtractionError::Io(e));
                }
            }
        }

        if filled < FRAME_BYTE_LEN {
            break;
        }

        let ts =
            ((f64::from(sample_index) / sample_fps).min(safe_max_ts) * 1000.0).round() / 1000.0;
        selector.push_sample(ts, &frame_buf);
        sample_index += 1;

        if last_emit.elapsed() >= Duration::from_millis(90) || sample_index == 1 {
            last_emit = Instant::now();
            let elapsed_ms = started_at.elapsed().as_millis() as u64;
            let frac = (f64::from(sample_index) / f64::from(expected_samples)).clamp(0.0, 0.99);
            let pct = (frac * 55.0).min(55.0);
            on_progress(ExtractionProgressEvent {
                job_id: request.job_id.clone(),
                video_id: request.video_id.clone(),
                phase: ExtractionPhase::Analyzing,
                processed_frames: sample_index,
                estimated_total_frames: expected_samples.max(sample_index),
                percent: pct,
                elapsed_ms,
                estimated_remaining_ms: estimate_remaining_ms(elapsed_ms, pct / 100.0),
            });
        }
    }

    let status = child.wait()?;
    let stderr_text = stderr_handle.join().unwrap_or_default();

    if cancel_flag.load(Ordering::SeqCst) {
        return Err(ExtractionError::Cancelled);
    }

    if !status.success() {
        return Err(ExtractionError::ExecutionFailed(
            stderr_text.trim().to_string(),
        ));
    }

    let (selected, stats): (Vec<SelectedSmartCandidate>, SmartExtractionStats) =
        selector.finalize();

    let targets: Vec<TargetTimestamp> = selected
        .into_iter()
        .map(|cand| TargetTimestamp {
            seconds: cand.timestamp_seconds,
            change_score: Some(cand.change_score),
            change_reason: Some(cand.reason),
        })
        .collect();

    let (frames, total_disk_bytes) = extract_timestamps_with_thumbnails(
        ffmpeg_path,
        metadata,
        request,
        estimate,
        &targets,
        job_frames_dir,
        job_thumbs_dir,
        cancel_flag,
        started_at,
        55.0,
        44.0,
        on_progress,
    )?;

    Ok((frames, total_disk_bytes, stats))
}

fn collect_sorted_files(dir: &Path, prefix: &str) -> Result<Vec<PathBuf>, std::io::Error> {
    let mut entries: Vec<PathBuf> = fs::read_dir(dir)?
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|path| {
            path.is_file()
                && path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|name| name.starts_with(prefix))
        })
        .collect();
    entries.sort();
    Ok(entries)
}

#[allow(clippy::too_many_arguments)]
fn run_single_pass_extraction<F>(
    ffmpeg_path: &Path,
    metadata: &VideoMetadata,
    request: &ExtractionRequest,
    estimate: &ExtractionEstimate,
    start: f64,
    end: f64,
    sub_mode: RangeSubMode,
    job_frames_dir: &Path,
    job_thumbs_dir: &Path,
    cancel_flag: &Arc<AtomicBool>,
    started_at: Instant,
    on_progress: F,
) -> Result<(Vec<CapturedFrame>, u64), ExtractionError>
where
    F: Fn(ExtractionProgressEvent) + Send + Sync + 'static,
{
    let effective_duration = (end - start).max(0.001);
    let ext = request.output_format.extension();
    let quality_args = quality_args_for_format(request.output_format, request.quality);
    let source = frame_source_for_mode(request.mode);

    let mut pre_filters: Vec<String> = Vec::new();
    match sub_mode {
        RangeSubMode::Full => {}
        RangeSubMode::Interval => {
            let interval = request.interval_seconds.unwrap_or(1.0);
            pre_filters.push(format!("fps=1/{interval:.6}"));
        }
        RangeSubMode::Count => {
            let count = f64::from(request.frame_count.unwrap_or(10).clamp(1, 5000));
            let rate = count / effective_duration;
            pre_filters.push(format!("fps={rate:.6}"));
        }
    }

    if let Some(scale) = build_scale_filter(request.resolution) {
        pre_filters.push(scale);
    }
    pre_filters.push("showinfo".to_string());

    let filter_complex = format!(
        "[0:v]{},split=2[out_full][out_small];[out_small]scale='min(480,iw)':-2[out_thumb]",
        pre_filters.join(",")
    );

    let raw_frame_pattern = job_frames_dir.join(format!("raw_%06d.{ext}"));
    let raw_thumb_pattern = job_thumbs_dir.join("raw_thumb_%06d.jpg");

    let mut cmd = create_secure_command(ffmpeg_path);
    cmd.args(["-hide_banner", "-loglevel", "info", "-y"]);

    if request.mode == ExtractionMode::Range && start > 0.0 {
        cmd.args(["-ss", &format!("{start:.3}")]);
    }

    cmd.args(["-i", &metadata.file_path]);

    if request.mode == ExtractionMode::Range {
        cmd.args(["-t", &format!("{effective_duration:.3}")]);
    }

    cmd.args(["-filter_complex", &filter_complex]);

    cmd.args(["-map", "[out_full]"]);
    if sub_mode == RangeSubMode::Full {
        cmd.args(["-fps_mode", "passthrough"]);
    }
    cmd.args(&quality_args);
    cmd.arg(&raw_frame_pattern);

    cmd.args(["-map", "[out_thumb]"]);
    if sub_mode == RangeSubMode::Full {
        cmd.args(["-fps_mode", "passthrough"]);
    }
    cmd.args(["-c:v", "mjpeg", "-strict", "unofficial", "-q:v", "4"]);
    cmd.arg(&raw_thumb_pattern);

    cmd.stdout(Stdio::null()).stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| ExtractionError::ExecutionFailed(e.to_string()))?;

    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| ExtractionError::ExecutionFailed("MISSING_STDERR_PIPE".to_string()))?;

    let progress_cb = Arc::new(on_progress);
    let progress_cb_thread = Arc::clone(&progress_cb);
    let job_id_thread = request.job_id.clone();
    let video_id_thread = request.video_id.clone();
    let est_total = estimate.estimated_frames.max(1);
    let is_range = request.mode == ExtractionMode::Range;

    let reader_handle = thread::spawn(move || {
        let reader = BufReader::new(stderr);
        let mut pts_times: Vec<f64> = Vec::new();
        let mut tail_errors: Vec<String> = Vec::new();
        let mut last_emit = Instant::now() - Duration::from_millis(200);

        for line in reader.lines().map_while(Result::ok) {
            if let Some(pts) = parse_showinfo_pts_time(&line) {
                let absolute_ts = if is_range { start + pts } else { pts };
                let rounded_ts = (absolute_ts.max(0.0) * 1000.0).round() / 1000.0;
                pts_times.push(rounded_ts);

                let processed = pts_times.len() as u32;
                if last_emit.elapsed() >= Duration::from_millis(80) || processed == 1 {
                    last_emit = Instant::now();
                    let elapsed_ms = started_at.elapsed().as_millis() as u64;
                    let by_time = (pts / effective_duration).clamp(0.0, 0.99);
                    let by_count = (f64::from(processed) / f64::from(est_total)).clamp(0.0, 0.99);
                    let fraction = if by_time > 0.0 { by_time } else { by_count };
                    progress_cb_thread(ExtractionProgressEvent {
                        job_id: job_id_thread.clone(),
                        video_id: video_id_thread.clone(),
                        phase: ExtractionPhase::Extracting,
                        processed_frames: processed,
                        estimated_total_frames: est_total.max(processed),
                        percent: (fraction * 99.0).min(99.0),
                        elapsed_ms,
                        estimated_remaining_ms: estimate_remaining_ms(elapsed_ms, fraction),
                    });
                }
            } else if !line.trim().is_empty() {
                if tail_errors.len() >= 15 {
                    tail_errors.remove(0);
                }
                tail_errors.push(line);
            }
        }

        (pts_times, tail_errors)
    });

    let exit_status = loop {
        if cancel_flag.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader_handle.join();
            return Err(ExtractionError::Cancelled);
        }

        if let Some(status) = child.try_wait()? {
            break status;
        }
        thread::sleep(Duration::from_millis(30));
    };

    let (pts_times, tail_errors) = reader_handle
        .join()
        .map_err(|_| ExtractionError::ExecutionFailed("STDERR_READER_PANICKED".to_string()))?;

    if cancel_flag.load(Ordering::SeqCst) {
        return Err(ExtractionError::Cancelled);
    }

    if !exit_status.success() {
        return Err(ExtractionError::ExecutionFailed(tail_errors.join("\n")));
    }

    progress_cb(ExtractionProgressEvent {
        job_id: request.job_id.clone(),
        video_id: request.video_id.clone(),
        phase: ExtractionPhase::Finalizing,
        processed_frames: pts_times.len() as u32,
        estimated_total_frames: (pts_times.len() as u32).max(1),
        percent: 99.0,
        elapsed_ms: started_at.elapsed().as_millis() as u64,
        estimated_remaining_ms: Some(0),
    });

    let raw_frames = collect_sorted_files(job_frames_dir, "raw_")?;
    let raw_thumbs = collect_sorted_files(job_thumbs_dir, "raw_thumb_")?;

    let mut frames = Vec::with_capacity(raw_frames.len());
    let mut total_disk_bytes: u64 = 0;

    for (idx, raw_frame_path) in raw_frames.into_iter().enumerate() {
        if cancel_flag.load(Ordering::SeqCst) {
            return Err(ExtractionError::Cancelled);
        }

        let seq = (idx as u32) + 1;
        let fallback_ts = if metadata.fps > 0.0 {
            start + (idx as f64) / metadata.fps
        } else {
            start + (idx as f64)
        };
        let ts = pts_times
            .get(idx)
            .copied()
            .unwrap_or((fallback_ts * 1000.0).round() / 1000.0);

        let display_name = build_frame_file_name_with_ext(seq, ts, ext);
        let final_frame_path = job_frames_dir.join(&display_name);
        fs::rename(&raw_frame_path, &final_frame_path)?;
        total_disk_bytes = total_disk_bytes.saturating_add(fs::metadata(&final_frame_path)?.len());

        let final_thumb_path = if let Some(raw_thumb) = raw_thumbs.get(idx) {
            let thumb_name = build_thumb_file_name(seq, ts);
            let renamed_thumb = job_thumbs_dir.join(&thumb_name);
            fs::rename(raw_thumb, &renamed_thumb)?;
            total_disk_bytes = total_disk_bytes.saturating_add(fs::metadata(&renamed_thumb)?.len());
            renamed_thumb
        } else {
            final_frame_path.clone()
        };

        frames.push(CapturedFrame {
            id: Uuid::new_v4().to_string(),
            video_id: request.video_id.clone(),
            sequence_number: seq,
            timestamp_seconds: ts,
            file_name: display_name,
            file_path: final_frame_path.to_string_lossy().to_string(),
            thumbnail_path: final_thumb_path.to_string_lossy().to_string(),
            width: estimate.output_width,
            height: estimate.output_height,
            source: source.clone(),
            change_score: None,
            change_reason: None,
        });
    }

    Ok((frames, total_disk_bytes))
}

pub fn run_extraction<F>(
    request: &ExtractionRequest,
    session: &SessionManager,
    config: &MediaToolsConfig,
    cancel_flag: Arc<AtomicBool>,
    on_progress: F,
) -> Result<ExtractionResult, ExtractionError>
where
    F: Fn(ExtractionProgressEvent) + Send + Sync + 'static,
{
    let started_at = Instant::now();
    let metadata = probe_video(&request.file_path, config)?;
    let estimate = estimate_extraction(&metadata, request)?;
    let (start, end) = resolve_time_window(&metadata, request)?;
    let sub_mode = resolve_effective_sub_mode(request);

    let ffmpeg = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref())
        .map_err(ExtractionError::FfmpegUnavailable)?;

    let on_progress_ref = Arc::new(on_progress);

    on_progress_ref(ExtractionProgressEvent {
        job_id: request.job_id.clone(),
        video_id: request.video_id.clone(),
        phase: ExtractionPhase::Preparing,
        processed_frames: 0,
        estimated_total_frames: estimate.estimated_frames,
        percent: 0.0,
        elapsed_ms: started_at.elapsed().as_millis() as u64,
        estimated_remaining_ms: None,
    });

    let (job_root, job_frames_dir, job_thumbs_dir) = session.create_job_dirs(&request.job_id)?;

    let outcome: Result<(Vec<CapturedFrame>, u64, Option<SmartExtractionStats>), ExtractionError> =
        if request.mode == ExtractionMode::Smart {
            let cb = Arc::clone(&on_progress_ref);
            let mut emit = move |ev: ExtractionProgressEvent| cb(ev);
            run_smart_extraction(
                &ffmpeg.path,
                &metadata,
                request,
                &estimate,
                &job_frames_dir,
                &job_thumbs_dir,
                &cancel_flag,
                started_at,
                &mut emit,
            )
            .map(|(frames, bytes, stats)| (frames, bytes, Some(stats)))
        } else if sub_mode == RangeSubMode::Count
            && request.frame_count.unwrap_or(10) <= MAX_FAST_SEEK_COUNT
        {
            let count = request
                .frame_count
                .unwrap_or(10)
                .clamp(1, MAX_FAST_SEEK_COUNT);
            let timestamps = compute_distributed_timestamps(
                start,
                end,
                metadata.duration_seconds,
                metadata.fps,
                count,
            );
            let targets: Vec<TargetTimestamp> = timestamps
                .into_iter()
                .map(|seconds| TargetTimestamp {
                    seconds,
                    change_score: None,
                    change_reason: None,
                })
                .collect();
            let cb = Arc::clone(&on_progress_ref);
            let mut emit = move |ev: ExtractionProgressEvent| cb(ev);
            extract_timestamps_with_thumbnails(
                &ffmpeg.path,
                &metadata,
                request,
                &estimate,
                &targets,
                &job_frames_dir,
                &job_thumbs_dir,
                &cancel_flag,
                started_at,
                0.0,
                99.0,
                &mut emit,
            )
            .map(|(frames, bytes)| (frames, bytes, None))
        } else {
            let cb_for_pass = Arc::clone(&on_progress_ref);
            run_single_pass_extraction(
                &ffmpeg.path,
                &metadata,
                request,
                &estimate,
                start,
                end,
                sub_mode,
                &job_frames_dir,
                &job_thumbs_dir,
                &cancel_flag,
                started_at,
                move |ev| cb_for_pass(ev),
            )
            .map(|(frames, bytes)| (frames, bytes, None))
        };

    match outcome {
        Ok((frames, total_disk_bytes, smart_stats)) => {
            let elapsed_ms = started_at.elapsed().as_millis() as u64;
            let total_frames = frames.len() as u32;
            on_progress_ref(ExtractionProgressEvent {
                job_id: request.job_id.clone(),
                video_id: request.video_id.clone(),
                phase: ExtractionPhase::Completed,
                processed_frames: total_frames,
                estimated_total_frames: total_frames,
                percent: 100.0,
                elapsed_ms,
                estimated_remaining_ms: Some(0),
            });
            Ok(ExtractionResult {
                job_id: request.job_id.clone(),
                video_id: request.video_id.clone(),
                frames,
                total_frames,
                total_disk_bytes,
                elapsed_ms,
                cancelled: false,
                smart_stats,
            })
        }
        Err(ExtractionError::Cancelled) => {
            SessionManager::cleanup_path(&job_root);
            on_progress_ref(ExtractionProgressEvent {
                job_id: request.job_id.clone(),
                video_id: request.video_id.clone(),
                phase: ExtractionPhase::Cancelled,
                processed_frames: 0,
                estimated_total_frames: estimate.estimated_frames,
                percent: 0.0,
                elapsed_ms: started_at.elapsed().as_millis() as u64,
                estimated_remaining_ms: None,
            });
            Err(ExtractionError::Cancelled)
        }
        Err(err) => {
            SessionManager::cleanup_path(&job_root);
            on_progress_ref(ExtractionProgressEvent {
                job_id: request.job_id.clone(),
                video_id: request.video_id.clone(),
                phase: ExtractionPhase::Failed,
                processed_frames: 0,
                estimated_total_frames: estimate.estimated_frames,
                percent: 0.0,
                elapsed_ms: started_at.elapsed().as_millis() as u64,
                estimated_remaining_ms: None,
            });
            Err(err)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::SmartProfile;
    use std::sync::Mutex;

    fn sample_metadata() -> VideoMetadata {
        VideoMetadata {
            file_path: "demo.mp4".to_string(),
            file_name: "demo.mp4".to_string(),
            extension: "mp4".to_string(),
            file_size_bytes: 10_000_000,
            duration_seconds: 20.0,
            width: 1920,
            height: 1080,
            fps: 30.0,
            codec: "h264".to_string(),
            pix_fmt: Some("yuv420p".to_string()),
            format_name: "mp4".to_string(),
            needs_proxy: false,
        }
    }

    fn base_request(file_path: String, mode: ExtractionMode) -> ExtractionRequest {
        ExtractionRequest {
            job_id: format!("job-{}", Uuid::new_v4()),
            video_id: "vid-test".to_string(),
            file_path,
            mode,
            interval_seconds: Some(0.5),
            frame_count: Some(5),
            range_start: None,
            range_end: None,
            range_sub_mode: None,
            smart_options: None,
            resolution: ResolutionPreset::Original,
            output_format: OutputImageFormat::Png,
            quality: 90,
        }
    }

    fn generate_test_video(ffmpeg_path: &str, out_path: &Path, extra_args: &[&str]) {
        let status = create_secure_command(Path::new(ffmpeg_path))
            .args(["-hide_banner", "-loglevel", "error", "-y"])
            .args(extra_args)
            .arg(out_path)
            .status()
            .expect("spawn ffmpeg for test video");
        assert!(status.success(), "ffmpeg failed generating {:?}", out_path);
    }

    #[test]
    fn computes_proportional_even_dimensions_without_upscaling() {
        assert_eq!(
            compute_output_dimensions(1920, 1080, ResolutionPreset::Original),
            (1920, 1080)
        );
        assert_eq!(
            compute_output_dimensions(1920, 1080, ResolutionPreset::P720),
            (1280, 720)
        );
        assert_eq!(
            compute_output_dimensions(640, 360, ResolutionPreset::P1080),
            (640, 360)
        );
    }

    #[test]
    fn parses_showinfo_pts_time() {
        let line = "[Parsed_showinfo_1 @ 000001] n:   4 pts:  12000 pts_time:1.250000 fmt:yuv420p";
        assert_eq!(parse_showinfo_pts_time(line), Some(1.25));
        assert_eq!(parse_showinfo_pts_time("unrelated ffmpeg log"), None);
    }

    #[test]
    fn estimates_frames_disk_and_confirmation_rules() {
        let meta = sample_metadata();

        let full_req = base_request("demo.mp4".to_string(), ExtractionMode::Full);
        let full_est = estimate_extraction(&meta, &full_req).expect("full estimate");
        assert_eq!(full_est.estimated_frames, 600);
        assert!(full_est.is_high_volume);
        assert!(full_est.requires_confirmation);
        assert!(full_est.estimated_disk_bytes > 100_000_000);

        let mut smart_req = base_request("demo.mp4".to_string(), ExtractionMode::Smart);
        smart_req.smart_options = Some(SmartExtractionOptions::for_profile(SmartProfile::Compact));
        let smart_est = estimate_extraction(&meta, &smart_req).expect("smart estimate");
        assert!(smart_est.estimated_frames <= 15);
        assert!(!smart_est.requires_confirmation);
    }

    #[test]
    fn validates_all_extraction_modes_formats_special_paths_and_vfr() {
        let config = MediaToolsConfig::default();
        let tools = crate::engine::ffmpeg::check_media_tools(&config);
        if !tools.ffmpeg.available || !tools.ffprobe.available {
            return;
        }
        let ffmpeg_path = tools.ffmpeg.path.expect("ffmpeg path");
        let session = SessionManager::new().expect("create session");

        // 1. MP4 H.264 with spaces and accented/special characters in path
        let special_dir = session.root_dir().join("pasta com espaços & acentuação");
        fs::create_dir_all(&special_dir).expect("create special dir");
        let mp4_path = special_dir.join("vídeo de teste (revisão #1).mp4");
        generate_test_video(
            &ffmpeg_path,
            &mp4_path,
            &[
                "-f",
                "lavfi",
                "-i",
                "testsrc2=duration=2:size=640x360:rate=15",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
            ],
        );

        let full_req = base_request(mp4_path.to_string_lossy().to_string(), ExtractionMode::Full);
        let progress_events = Arc::new(Mutex::new(Vec::<ExtractionProgressEvent>::new()));
        let progress_clone = Arc::clone(&progress_events);
        let full_res = run_extraction(
            &full_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            move |ev| {
                progress_clone.lock().expect("lock").push(ev);
            },
        )
        .expect("full extraction");
        assert!(full_res.total_frames >= 28 && full_res.total_frames <= 32);
        assert!(full_res.total_disk_bytes > 0);
        assert!(Path::new(&full_res.frames[0].file_path).exists());
        assert!(Path::new(&full_res.frames[0].thumbnail_path).exists());
        let events = progress_events.lock().expect("lock");
        assert!(events.iter().any(|e| e.phase == ExtractionPhase::Completed));

        let mut interval_req = base_request(
            mp4_path.to_string_lossy().to_string(),
            ExtractionMode::Interval,
        );
        interval_req.interval_seconds = Some(0.5);
        interval_req.output_format = OutputImageFormat::Jpg;
        interval_req.quality = 80;
        let interval_res = run_extraction(
            &interval_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("interval extraction");
        assert!(interval_res.total_frames >= 3 && interval_res.total_frames <= 5);
        assert!(interval_res.frames[0].file_name.ends_with(".jpg"));

        let mut count_req = base_request(
            mp4_path.to_string_lossy().to_string(),
            ExtractionMode::Count,
        );
        count_req.frame_count = Some(5);
        count_req.output_format = OutputImageFormat::Webp;
        count_req.quality = 85;
        let count_res = run_extraction(
            &count_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("count extraction");
        assert_eq!(count_res.total_frames, 5);
        assert!(count_res.frames[0].file_name.ends_with(".webp"));

        let mut range_req = base_request(
            mp4_path.to_string_lossy().to_string(),
            ExtractionMode::Range,
        );
        range_req.range_start = Some(0.5);
        range_req.range_end = Some(1.5);
        range_req.range_sub_mode = Some(RangeSubMode::Count);
        range_req.frame_count = Some(4);
        let range_res = run_extraction(
            &range_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("range extraction");
        assert_eq!(range_res.total_frames, 4);
        assert!(range_res.frames[0].timestamp_seconds >= 0.45);
        assert!(range_res.frames[3].timestamp_seconds <= 1.55);

        // 2. WebM (VP9) 1280x720 24fps downscaled to 480p
        let webm_path = session.root_dir().join("clip_720p.webm");
        generate_test_video(
            &ffmpeg_path,
            &webm_path,
            &[
                "-f",
                "lavfi",
                "-i",
                "testsrc=duration=1.5:size=1280x720:rate=24",
                "-c:v",
                "libvpx-vp9",
                "-deadline",
                "realtime",
                "-cpu-used",
                "8",
            ],
        );
        let mut webm_req = base_request(
            webm_path.to_string_lossy().to_string(),
            ExtractionMode::Count,
        );
        webm_req.frame_count = Some(3);
        webm_req.resolution = ResolutionPreset::P480;
        let webm_res = run_extraction(
            &webm_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("webm 480p extraction");
        assert_eq!(webm_res.total_frames, 3);
        assert_eq!(webm_res.frames[0].height, 480);

        // 3. MKV (H.264) 854x480 25fps
        let mkv_path = session.root_dir().join("clip_480p.mkv");
        generate_test_video(
            &ffmpeg_path,
            &mkv_path,
            &[
                "-f",
                "lavfi",
                "-i",
                "testsrc=duration=1.2:size=854x480:rate=25",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
            ],
        );
        let mut mkv_req = base_request(
            mkv_path.to_string_lossy().to_string(),
            ExtractionMode::Interval,
        );
        mkv_req.interval_seconds = Some(0.5);
        let mkv_res = run_extraction(
            &mkv_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("mkv extraction");
        assert!(mkv_res.total_frames >= 2);

        // 4. Variable Frame Rate (VFR) MKV concatenating 10 fps (1s) + 30 fps (1s) = 40 frames
        let vfr_path = session.root_dir().join("vfr_sample.mkv");
        generate_test_video(
            &ffmpeg_path,
            &vfr_path,
            &[
                "-f",
                "lavfi",
                "-i",
                "testsrc2=duration=1:size=320x180:rate=10",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=duration=1:size=320x180:rate=30",
                "-filter_complex",
                "[0:v]settb=1/1000[a];[1:v]settb=1/1000[b];[a][b]concat=n=2:v=1:a=0[v]",
                "-map",
                "[v]",
                "-fps_mode",
                "passthrough",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
            ],
        );
        let vfr_req = base_request(vfr_path.to_string_lossy().to_string(), ExtractionMode::Full);
        let vfr_res = run_extraction(
            &vfr_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("vfr full extraction");
        assert!(
            vfr_res.total_frames >= 35,
            "expected >=35 VFR frames, got {}",
            vfr_res.total_frames
        );
        for pair in vfr_res.frames.windows(2) {
            assert!(pair[1].timestamp_seconds >= pair[0].timestamp_seconds);
        }
        let slow_delta = vfr_res.frames[2].timestamp_seconds - vfr_res.frames[1].timestamp_seconds;
        let fast_delta =
            vfr_res.frames[25].timestamp_seconds - vfr_res.frames[24].timestamp_seconds;
        assert!(
            slow_delta > fast_delta * 1.8,
            "expected VFR cadence preserved (slow_delta={slow_delta}, fast_delta={fast_delta})"
        );

        let root = session.root_dir().to_path_buf();
        session.cleanup();
        assert!(!root.exists());
    }

    #[test]
    fn smart_extraction_detects_ui_states_modal_toast_and_page_change() {
        let config = MediaToolsConfig::default();
        let tools = crate::engine::ffmpeg::check_media_tools(&config);
        if !tools.ffmpeg.available || !tools.ffprobe.available {
            return;
        }
        let ffmpeg_path = tools.ffmpeg.path.expect("ffmpeg path");
        let session = SessionManager::new().expect("create session");

        // Synthetic 8-second software UI recording (160 frames at 20 fps) with 4 distinct states:
        // 0-2s: Base app layout (light canvas + dark header + sidebar)
        // 2-4s: Center modal dialog opens
        // 4-6s: Compact error toast notification appears in top-right corner
        // 6-8s: Full page switch to dark dashboard view
        let ui_video = session.root_dir().join("ui_recording_sim.mp4");
        generate_test_video(
            &ffmpeg_path,
            &ui_video,
            &[
                "-f",
                "lavfi",
                "-i",
                "color=c=0xF2F2F2:s=640x360:d=2:r=20",
                "-f",
                "lavfi",
                "-i",
                "color=c=0xF2F2F2:s=640x360:d=2:r=20",
                "-f",
                "lavfi",
                "-i",
                "color=c=0xF2F2F2:s=640x360:d=2:r=20",
                "-f",
                "lavfi",
                "-i",
                "color=c=0x161616:s=640x360:d=2:r=20",
                "-filter_complex",
                concat!(
                    "[0:v]drawbox=x=0:y=0:w=640:h=44:color=0x181818:t=fill,drawbox=x=0:y=44:w=120:h=316:color=0xDCDCDC:t=fill[s0];",
                    "[1:v]drawbox=x=0:y=0:w=640:h=44:color=0x181818:t=fill,drawbox=x=0:y=44:w=120:h=316:color=0xDCDCDC:t=fill,drawbox=x=180:y=85:w=280:h=190:color=0x202020:t=fill[s1];",
                    "[2:v]drawbox=x=0:y=0:w=640:h=44:color=0x181818:t=fill,drawbox=x=0:y=44:w=120:h=316:color=0xDCDCDC:t=fill,drawbox=x=180:y=85:w=280:h=190:color=0x202020:t=fill,drawbox=x=470:y=56:w=150:h=56:color=0x111111:t=fill[s2];",
                    "[3:v]drawbox=x=0:y=0:w=640:h=44:color=0xEAEAEA:t=fill,drawbox=x=40:y=80:w=560:h=220:color=0x303030:t=fill[s3];",
                    "[s0][s1][s2][s3]concat=n=4:v=1:a=0[v]"
                ),
                "-map",
                "[v]",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
            ],
        );

        let mut smart_req = base_request(
            ui_video.to_string_lossy().to_string(),
            ExtractionMode::Smart,
        );
        smart_req.smart_options = Some(SmartExtractionOptions::for_profile(SmartProfile::Ui));

        let phases = Arc::new(Mutex::new(Vec::<ExtractionPhase>::new()));
        let phases_clone = Arc::clone(&phases);
        let smart_res = run_extraction(
            &smart_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            move |ev| {
                phases_clone.lock().expect("lock").push(ev.phase);
            },
        )
        .expect("smart extraction on simulated UI video");

        // Should dramatically compress 160 raw frames into ~4 meaningful UI states
        assert!(
            smart_res.total_frames >= 4 && smart_res.total_frames <= 6,
            "expected 4-6 representative UI states, got {}",
            smart_res.total_frames
        );
        let stats = smart_res.smart_stats.expect("smart stats present");
        assert!(stats.analyzed_samples >= 20);
        assert!(stats.discarded_duplicates >= 15);
        assert!(stats.reduction_percent >= 65.0);
        assert_eq!(smart_res.frames[0].source, FrameSource::Smart);
        assert!(Path::new(&smart_res.frames[0].file_path).exists());
        assert!(Path::new(&smart_res.frames[0].thumbnail_path).exists());
        assert!(phases
            .lock()
            .expect("lock")
            .contains(&ExtractionPhase::Analyzing));

        // Verify Compact profile max_frames cap is strictly enforced
        let mut compact_req = base_request(
            ui_video.to_string_lossy().to_string(),
            ExtractionMode::Smart,
        );
        let mut compact_opts = SmartExtractionOptions::for_profile(SmartProfile::Compact);
        compact_opts.max_frames = 2;
        compact_req.smart_options = Some(compact_opts);
        let compact_res = run_extraction(
            &compact_req,
            &session,
            &config,
            Arc::new(AtomicBool::new(false)),
            |_| {},
        )
        .expect("compact smart extraction");
        assert_eq!(compact_res.total_frames, 2);

        session.cleanup();
    }

    #[test]
    fn cancels_extraction_cleanly_and_removes_partial_temp_files() {
        let config = MediaToolsConfig::default();
        let tools = crate::engine::ffmpeg::check_media_tools(&config);
        if !tools.ffmpeg.available || !tools.ffprobe.available {
            return;
        }
        let ffmpeg_path = tools.ffmpeg.path.expect("ffmpeg path");
        let session = SessionManager::new().expect("create session");

        let long_video = session.root_dir().join("cancel_target.mp4");
        generate_test_video(
            &ffmpeg_path,
            &long_video,
            &[
                "-f",
                "lavfi",
                "-i",
                "testsrc2=duration=12:size=640x360:rate=30",
                "-c:v",
                "libx264",
                "-preset",
                "ultrafast",
                "-pix_fmt",
                "yuv420p",
            ],
        );

        let mut req = base_request(
            long_video.to_string_lossy().to_string(),
            ExtractionMode::Full,
        );
        req.job_id = "job-cancel-check".to_string();
        let cancel_flag = Arc::new(AtomicBool::new(false));
        let cancel_trigger = Arc::clone(&cancel_flag);

        let outcome = run_extraction(&req, &session, &config, cancel_flag, move |ev| {
            if ev.phase == ExtractionPhase::Extracting && ev.processed_frames >= 1 {
                cancel_trigger.store(true, Ordering::SeqCst);
            }
        });

        assert!(matches!(outcome, Err(ExtractionError::Cancelled)));
        let job_dir = session.jobs_dir().join("job-cancel-check");
        assert!(
            !job_dir.exists(),
            "partial temp directory for cancelled job must be cleaned up"
        );

        // Also test cancellation during Smart analysis phase
        let mut smart_cancel_req = base_request(
            long_video.to_string_lossy().to_string(),
            ExtractionMode::Smart,
        );
        smart_cancel_req.job_id = "job-smart-cancel".to_string();
        let smart_flag = Arc::new(AtomicBool::new(false));
        let smart_trigger = Arc::clone(&smart_flag);
        let smart_outcome = run_extraction(
            &smart_cancel_req,
            &session,
            &config,
            smart_flag,
            move |ev| {
                if ev.phase == ExtractionPhase::Analyzing && ev.processed_frames >= 1 {
                    smart_trigger.store(true, Ordering::SeqCst);
                }
            },
        );
        assert!(matches!(smart_outcome, Err(ExtractionError::Cancelled)));
        assert!(!session.jobs_dir().join("job-smart-cancel").exists());

        session.cleanup();
    }
}
