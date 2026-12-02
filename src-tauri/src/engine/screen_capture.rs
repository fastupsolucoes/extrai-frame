use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use thiserror::Error;

use crate::engine::context_export::sanitize_folder_slug;
use crate::engine::ffmpeg::{create_secure_command, resolve_binary};
use crate::types::{
    DesktopPreviewSnapshot, DisplayInfo, MediaToolsConfig, ScreenCaptureSources,
    ScreenRecordingRequest, ScreenRecordingResult, ScreenRecordingState, ScreenRecordingStatus,
    ScreenRegion, WindowInfo,
};
use crate::workspace::session::SessionManager;

#[derive(Debug, Error)]
pub enum ScreenCaptureError {
    #[error("UNSUPPORTED_PLATFORM")]
    UnsupportedPlatform,
    #[error("FFMPEG_UNAVAILABLE:{0}")]
    FfmpegUnavailable(String),
    #[error("RECORDING_ALREADY_ACTIVE")]
    RecordingAlreadyActive,
    #[error("NO_ACTIVE_RECORDING")]
    NoActiveRecording,
    #[error("INVALID_RECORDING_STATE")]
    InvalidRecordingState,
    #[error("INVALID_CAPTURE_REGION")]
    InvalidCaptureRegion,
    #[error("CAPTURE_FAILED:{0}")]
    CaptureFailed(String),
    #[error("IO_ERROR:{0}")]
    Io(#[from] std::io::Error),
}

/// Normalizes and clamps a requested capture region to valid even dimensions
/// within the desktop's virtual screen bounds (required for H.264 yuv420p).
pub fn normalize_capture_region(
    region: ScreenRegion,
    virtual_bounds: ScreenRegion,
) -> Result<ScreenRegion, ScreenCaptureError> {
    if virtual_bounds.width < 64 || virtual_bounds.height < 64 {
        return Err(ScreenCaptureError::InvalidCaptureRegion);
    }

    let min_x = virtual_bounds.x;
    let min_y = virtual_bounds.y;
    let max_x = virtual_bounds.x + virtual_bounds.width as i32;
    let max_y = virtual_bounds.y + virtual_bounds.height as i32;

    let x = region.x.clamp(min_x, max_x - 64);
    let y = region.y.clamp(min_y, max_y - 64);
    let max_w = (max_x - x).max(64) as u32;
    let max_h = (max_y - y).max(64) as u32;

    let raw_w = if region.width == 0 {
        max_w
    } else {
        region.width.clamp(64, max_w)
    };
    let raw_h = if region.height == 0 {
        max_h
    } else {
        region.height.clamp(64, max_h)
    };

    // Force even dimensions for yuv420p
    let width = (raw_w & !1).max(64);
    let height = (raw_h & !1).max(64);

    Ok(ScreenRegion {
        x,
        y,
        width,
        height,
    })
}

pub fn build_gdigrab_segment_args(
    region: ScreenRegion,
    fps: u32,
    draw_mouse: bool,
    output_path: &Path,
) -> Vec<String> {
    let clamped_fps = fps.clamp(5, 60);
    vec![
        "-hide_banner".to_string(),
        "-loglevel".to_string(),
        "error".to_string(),
        "-y".to_string(),
        "-f".to_string(),
        "gdigrab".to_string(),
        "-framerate".to_string(),
        clamped_fps.to_string(),
        "-draw_mouse".to_string(),
        if draw_mouse { "1" } else { "0" }.to_string(),
        "-offset_x".to_string(),
        region.x.to_string(),
        "-offset_y".to_string(),
        region.y.to_string(),
        "-video_size".to_string(),
        format!("{}x{}", region.width, region.height),
        "-i".to_string(),
        "desktop".to_string(),
        "-vf".to_string(),
        "scale=trunc(iw/2)*2:trunc(ih/2)*2".to_string(),
        "-c:v".to_string(),
        "libx264".to_string(),
        "-preset".to_string(),
        "ultrafast".to_string(),
        "-crf".to_string(),
        "20".to_string(),
        "-pix_fmt".to_string(),
        "yuv420p".to_string(),
        "-movflags".to_string(),
        "+faststart".to_string(),
        output_path.to_string_lossy().to_string(),
    ]
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::*;
    use std::ffi::c_void;

    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;
    const SM_XVIRTUALSCREEN: i32 = 76;
    const SM_YVIRTUALSCREEN: i32 = 77;
    const SM_CXVIRTUALSCREEN: i32 = 78;
    const SM_CYVIRTUALSCREEN: i32 = 79;
    const MONITORINFOF_PRIMARY: u32 = 1;

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    struct MonitorInfo {
        cb_size: u32,
        rc_monitor: Rect,
        rc_work: Rect,
        dw_flags: u32,
    }

    type HMonitor = *mut c_void;
    type Hdc = *mut c_void;
    type Hwnd = *mut c_void;
    type LParam = isize;
    type Bool = i32;

    type MonitorEnumProc = unsafe extern "system" fn(HMonitor, Hdc, *mut Rect, LParam) -> Bool;
    type EnumWindowsProc = unsafe extern "system" fn(Hwnd, LParam) -> Bool;

    #[link(name = "user32")]
    extern "system" {
        fn GetSystemMetrics(index: i32) -> i32;
        fn EnumDisplayMonitors(
            hdc: Hdc,
            clip: *const Rect,
            callback: MonitorEnumProc,
            data: LParam,
        ) -> Bool;
        fn GetMonitorInfoW(hmonitor: HMonitor, info: *mut MonitorInfo) -> Bool;
        fn EnumWindows(callback: EnumWindowsProc, lparam: LParam) -> Bool;
        fn IsWindowVisible(hwnd: Hwnd) -> Bool;
        fn IsIconic(hwnd: Hwnd) -> Bool;
        fn GetWindowTextLengthW(hwnd: Hwnd) -> i32;
        fn GetWindowTextW(hwnd: Hwnd, buf: *mut u16, max_count: i32) -> i32;
        fn GetWindowRect(hwnd: Hwnd, rect: *mut Rect) -> Bool;
    }

    unsafe extern "system" fn monitor_enum_cb(
        hmonitor: HMonitor,
        _hdc: Hdc,
        _rect: *mut Rect,
        lparam: LParam,
    ) -> Bool {
        let displays = &mut *(lparam as *mut Vec<DisplayInfo>);
        let mut info = MonitorInfo {
            cb_size: std::mem::size_of::<MonitorInfo>() as u32,
            rc_monitor: Rect::default(),
            rc_work: Rect::default(),
            dw_flags: 0,
        };
        if GetMonitorInfoW(hmonitor, &mut info) != 0 {
            let w = (info.rc_monitor.right - info.rc_monitor.left).max(0) as u32;
            let h = (info.rc_monitor.bottom - info.rc_monitor.top).max(0) as u32;
            if w > 0 && h > 0 {
                let idx = displays.len() + 1;
                let is_primary = (info.dw_flags & MONITORINFOF_PRIMARY) != 0;
                displays.push(DisplayInfo {
                    id: format!("display-{idx}"),
                    name: format!("Display {idx}"),
                    x: info.rc_monitor.left,
                    y: info.rc_monitor.top,
                    width: w,
                    height: h,
                    is_primary,
                });
            }
        }
        1
    }

    unsafe extern "system" fn window_enum_cb(hwnd: Hwnd, lparam: LParam) -> Bool {
        let windows = &mut *(lparam as *mut Vec<WindowInfo>);
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
            return 1;
        }
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return 1;
        }
        let mut buf: Vec<u16> = vec![0; (len as usize) + 1];
        let written = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if written <= 0 {
            return 1;
        }
        let title = String::from_utf16_lossy(&buf[..(written as usize)])
            .trim()
            .to_string();
        if title.is_empty()
            || title == "Program Manager"
            || title == "Windows Input Experience"
            || title == "Microsoft Text Input Application"
        {
            return 1;
        }

        let mut rect = Rect::default();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return 1;
        }
        let w = (rect.right - rect.left).max(0) as u32;
        let h = (rect.bottom - rect.top).max(0) as u32;
        if w < 120 || h < 80 {
            return 1;
        }

        windows.push(WindowInfo {
            id: format!("win-{:x}", hwnd as usize),
            title,
            x: rect.left,
            y: rect.top,
            width: w,
            height: h,
        });
        1
    }

    pub fn enumerate_sources() -> ScreenCaptureSources {
        unsafe {
            let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
            let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
            let mut vw = GetSystemMetrics(SM_CXVIRTUALSCREEN).max(0) as u32;
            let mut vh = GetSystemMetrics(SM_CYVIRTUALSCREEN).max(0) as u32;

            if vw == 0 || vh == 0 {
                vw = GetSystemMetrics(SM_CXSCREEN).max(1280) as u32;
                vh = GetSystemMetrics(SM_CYSCREEN).max(720) as u32;
            }

            let virtual_bounds = ScreenRegion {
                x: vx,
                y: vy,
                width: vw,
                height: vh,
            };

            let mut displays: Vec<DisplayInfo> = Vec::new();
            let displays_ptr = (&mut displays as *mut Vec<DisplayInfo>) as LParam;
            let _ = EnumDisplayMonitors(
                std::ptr::null_mut(),
                std::ptr::null(),
                monitor_enum_cb,
                displays_ptr,
            );

            if displays.is_empty() {
                displays.push(DisplayInfo {
                    id: "display-1".to_string(),
                    name: "Display 1".to_string(),
                    x: 0,
                    y: 0,
                    width: vw,
                    height: vh,
                    is_primary: true,
                });
            } else {
                displays.sort_by_key(|d| (!d.is_primary, d.x, d.y));
            }

            let mut windows: Vec<WindowInfo> = Vec::new();
            let windows_ptr = (&mut windows as *mut Vec<WindowInfo>) as LParam;
            let _ = EnumWindows(window_enum_cb, windows_ptr);
            windows.truncate(40);

            ScreenCaptureSources {
                supported: true,
                virtual_bounds,
                displays,
                windows,
            }
        }
    }
}

pub fn list_capture_sources() -> ScreenCaptureSources {
    #[cfg(target_os = "windows")]
    {
        win32::enumerate_sources()
    }
    #[cfg(not(target_os = "windows"))]
    {
        ScreenCaptureSources {
            supported: false,
            virtual_bounds: ScreenRegion {
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
            },
            displays: Vec::new(),
            windows: Vec::new(),
        }
    }
}

pub fn capture_desktop_preview(
    session: &SessionManager,
    config: &MediaToolsConfig,
) -> Result<DesktopPreviewSnapshot, ScreenCaptureError> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (session, config);
        return Err(ScreenCaptureError::UnsupportedPlatform);
    }

    #[cfg(target_os = "windows")]
    {
        let sources = win32::enumerate_sources();
        let bounds = sources.virtual_bounds;
        let ffmpeg = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref())
            .map_err(|e| ScreenCaptureError::FfmpegUnavailable(e.to_string()))?;

        let preview_path = session
            .recordings_dir()
            .join(format!("desktop_preview_{}.jpg", uuid::Uuid::new_v4()));

        let mut cmd = create_secure_command(&ffmpeg.path);
        cmd.args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "gdigrab",
            "-framerate",
            "1",
            "-draw_mouse",
            "0",
            "-offset_x",
            &bounds.x.to_string(),
            "-offset_y",
            &bounds.y.to_string(),
            "-video_size",
            &format!("{}x{}", bounds.width, bounds.height),
            "-i",
            "desktop",
            "-frames:v",
            "1",
            "-vf",
            "scale='min(1280,iw)':-2",
            "-c:v",
            "mjpeg",
            "-strict",
            "unofficial",
            "-q:v",
            "4",
            &preview_path.to_string_lossy(),
        ]);

        let output = cmd.output()?;
        if !output.status.success() || !preview_path.is_file() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(ScreenCaptureError::CaptureFailed(stderr.trim().to_string()));
        }

        Ok(DesktopPreviewSnapshot {
            file_path: preview_path.to_string_lossy().to_string(),
            bounds,
        })
    }
}

struct ActiveRecordingSession {
    work_dir: PathBuf,
    ffmpeg_path: PathBuf,
    region: ScreenRegion,
    fps: u32,
    draw_mouse: bool,
    label: String,
    state: ScreenRecordingState,
    child: Option<Child>,
    segments: Vec<PathBuf>,
    accumulated_ms: u64,
    segment_started_at: Option<Instant>,
}

#[derive(Clone, Default)]
pub struct ScreenRecorderManager {
    inner: Arc<Mutex<Option<ActiveRecordingSession>>>,
}

fn spawn_segment_ffmpeg(
    ffmpeg_path: &Path,
    region: ScreenRegion,
    fps: u32,
    draw_mouse: bool,
    output_path: &Path,
) -> Result<Child, ScreenCaptureError> {
    let args = build_gdigrab_segment_args(region, fps, draw_mouse, output_path);
    let mut cmd = create_secure_command(ffmpeg_path);
    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

    cmd.spawn()
        .map_err(|e| ScreenCaptureError::CaptureFailed(format!("failed to start ffmpeg: {e}")))
}

fn stop_child_gracefully(mut child: Child) {
    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(b"q\n");
        let _ = stdin.flush();
    }

    let deadline = Instant::now() + Duration::from_secs(6);
    while Instant::now() < deadline {
        match child.try_wait() {
            Ok(Some(_)) => return,
            Ok(None) => thread::sleep(Duration::from_millis(50)),
            Err(_) => break,
        }
    }

    let _ = child.kill();
    let _ = child.wait();
}

pub fn concat_segments(
    ffmpeg_path: &Path,
    segments: &[PathBuf],
    output_path: &Path,
    work_dir: &Path,
) -> Result<(), ScreenCaptureError> {
    if segments.is_empty() {
        return Err(ScreenCaptureError::CaptureFailed(
            "no recorded segments available".to_string(),
        ));
    }

    if segments.len() == 1 {
        if fs::rename(&segments[0], output_path).is_err() {
            fs::copy(&segments[0], output_path)?;
            let _ = fs::remove_file(&segments[0]);
        }
        return Ok(());
    }

    let list_path = work_dir.join("concat_list.txt");
    let mut list_content = String::new();
    for seg in segments {
        let normalized = seg
            .to_string_lossy()
            .replace('\\', "/")
            .replace('\'', "'\\''");
        list_content.push_str(&format!("file '{normalized}'\n"));
    }
    fs::write(&list_path, list_content)?;

    let mut cmd = create_secure_command(ffmpeg_path);
    cmd.args([
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        &list_path.to_string_lossy(),
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        &output_path.to_string_lossy(),
    ]);

    let output = cmd.output()?;
    if !output.status.success() || !output_path.is_file() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(ScreenCaptureError::CaptureFailed(format!(
            "concat failed: {}",
            stderr.trim()
        )));
    }
    Ok(())
}

impl ScreenRecorderManager {
    pub fn status(&self) -> ScreenRecordingStatus {
        let guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        match guard.as_ref() {
            None => ScreenRecordingStatus {
                state: ScreenRecordingState::Idle,
                elapsed_ms: 0,
                segments_count: 0,
                region: None,
                fps: 0,
            },
            Some(active) => {
                let extra_ms = match active.segment_started_at {
                    Some(started) if active.state == ScreenRecordingState::Recording => {
                        started.elapsed().as_millis() as u64
                    }
                    _ => 0,
                };
                ScreenRecordingStatus {
                    state: active.state,
                    elapsed_ms: active.accumulated_ms.saturating_add(extra_ms),
                    segments_count: active.segments.len() as u32,
                    region: Some(active.region),
                    fps: active.fps,
                }
            }
        }
    }

    pub fn start(
        &self,
        request: &ScreenRecordingRequest,
        session: &SessionManager,
        config: &MediaToolsConfig,
    ) -> Result<ScreenRecordingStatus, ScreenCaptureError> {
        #[cfg(not(target_os = "windows"))]
        {
            let _ = (request, session, config);
            return Err(ScreenCaptureError::UnsupportedPlatform);
        }

        #[cfg(target_os = "windows")]
        {
            let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            if guard.is_some() {
                return Err(ScreenCaptureError::RecordingAlreadyActive);
            }

            let sources = win32::enumerate_sources();
            let region = normalize_capture_region(request.region, sources.virtual_bounds)?;
            let fps = request.fps.clamp(5, 60);
            let ffmpeg = resolve_binary("ffmpeg", config.ffmpeg_path.as_deref())
                .map_err(|e| ScreenCaptureError::FfmpegUnavailable(e.to_string()))?;

            let work_dir = session
                .recordings_dir()
                .join(format!("rec_{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(&work_dir)?;

            let seg_path = work_dir.join("seg_000.mp4");
            let child =
                spawn_segment_ffmpeg(&ffmpeg.path, region, fps, request.draw_mouse, &seg_path)?;

            *guard = Some(ActiveRecordingSession {
                work_dir,
                ffmpeg_path: ffmpeg.path,
                region,
                fps,
                draw_mouse: request.draw_mouse,
                label: request.label.clone(),
                state: ScreenRecordingState::Recording,
                child: Some(child),
                segments: vec![seg_path],
                accumulated_ms: 0,
                segment_started_at: Some(Instant::now()),
            });

            Ok(ScreenRecordingStatus {
                state: ScreenRecordingState::Recording,
                elapsed_ms: 0,
                segments_count: 1,
                region: Some(region),
                fps,
            })
        }
    }

    pub fn pause(&self) -> Result<ScreenRecordingStatus, ScreenCaptureError> {
        let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let active = guard
            .as_mut()
            .ok_or(ScreenCaptureError::NoActiveRecording)?;

        if active.state != ScreenRecordingState::Recording {
            return Err(ScreenCaptureError::InvalidRecordingState);
        }

        if let Some(started) = active.segment_started_at.take() {
            active.accumulated_ms = active
                .accumulated_ms
                .saturating_add(started.elapsed().as_millis() as u64);
        }

        if let Some(child) = active.child.take() {
            stop_child_gracefully(child);
        }

        active.state = ScreenRecordingState::Paused;
        Ok(ScreenRecordingStatus {
            state: active.state,
            elapsed_ms: active.accumulated_ms,
            segments_count: active.segments.len() as u32,
            region: Some(active.region),
            fps: active.fps,
        })
    }

    pub fn resume(&self) -> Result<ScreenRecordingStatus, ScreenCaptureError> {
        let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let active = guard
            .as_mut()
            .ok_or(ScreenCaptureError::NoActiveRecording)?;

        if active.state != ScreenRecordingState::Paused {
            return Err(ScreenCaptureError::InvalidRecordingState);
        }

        let seg_index = active.segments.len();
        let seg_path = active.work_dir.join(format!("seg_{seg_index:03}.mp4"));
        let child = spawn_segment_ffmpeg(
            &active.ffmpeg_path,
            active.region,
            active.fps,
            active.draw_mouse,
            &seg_path,
        )?;

        active.segments.push(seg_path);
        active.child = Some(child);
        active.segment_started_at = Some(Instant::now());
        active.state = ScreenRecordingState::Recording;

        Ok(ScreenRecordingStatus {
            state: active.state,
            elapsed_ms: active.accumulated_ms,
            segments_count: active.segments.len() as u32,
            region: Some(active.region),
            fps: active.fps,
        })
    }

    pub fn stop(
        &self,
        session: &SessionManager,
    ) -> Result<ScreenRecordingResult, ScreenCaptureError> {
        let mut active = {
            let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            guard.take().ok_or(ScreenCaptureError::NoActiveRecording)?
        };

        if let Some(started) = active.segment_started_at.take() {
            if active.state == ScreenRecordingState::Recording {
                active.accumulated_ms = active
                    .accumulated_ms
                    .saturating_add(started.elapsed().as_millis() as u64);
            }
        }

        if let Some(child) = active.child.take() {
            stop_child_gracefully(child);
        }

        let valid_segments: Vec<PathBuf> = active
            .segments
            .into_iter()
            .filter(|p| fs::metadata(p).map(|m| m.len() > 256).unwrap_or(false))
            .collect();

        if valid_segments.is_empty() {
            SessionManager::cleanup_path(&active.work_dir);
            return Err(ScreenCaptureError::CaptureFailed(
                "recording produced no valid video data".to_string(),
            ));
        }

        let ts_secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let slug = sanitize_folder_slug(&active.label)
            .replace("contexto-", "")
            .replace("context-", "");
        let base_slug = if slug.is_empty() || slug == "ia" {
            "gravacao".to_string()
        } else {
            slug
        };
        let file_name = format!("{base_slug}_{ts_secs}.mp4");
        let final_path = session.recordings_dir().join(&file_name);

        let segments_count = valid_segments.len() as u32;
        let concat_res = concat_segments(
            &active.ffmpeg_path,
            &valid_segments,
            &final_path,
            &active.work_dir,
        );
        SessionManager::cleanup_path(&active.work_dir);
        concat_res?;

        let file_size_bytes = fs::metadata(&final_path)?.len();
        Ok(ScreenRecordingResult {
            file_path: final_path.to_string_lossy().to_string(),
            file_name,
            elapsed_ms: active.accumulated_ms,
            segments_count,
            file_size_bytes,
        })
    }

    pub fn cancel(&self) {
        let active = {
            let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            guard.take()
        };

        if let Some(mut session) = active {
            if let Some(child) = session.child.take() {
                stop_child_gracefully(child);
            }
            SessionManager::cleanup_path(&session.work_dir);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::probe;

    #[test]
    fn normalizes_and_clamps_capture_regions_to_even_dimensions() {
        let bounds = ScreenRegion {
            x: -1920,
            y: 0,
            width: 3840,
            height: 1080,
        };

        let r = normalize_capture_region(
            ScreenRegion {
                x: 100,
                y: 50,
                width: 1281,
                height: 721,
            },
            bounds,
        )
        .expect("normalize");
        assert_eq!(r.x, 100);
        assert_eq!(r.y, 50);
        assert_eq!(r.width, 1280);
        assert_eq!(r.height, 720);

        // Clamps out-of-bounds negative/oversized values
        let clamped = normalize_capture_region(
            ScreenRegion {
                x: -5000,
                y: -200,
                width: 9999,
                height: 9999,
            },
            bounds,
        )
        .expect("clamp");
        assert_eq!(clamped.x, -1920);
        assert_eq!(clamped.y, 0);
        assert_eq!(clamped.width, 3840);
        assert_eq!(clamped.height, 1080);
    }

    #[test]
    fn builds_secure_gdigrab_args_without_shell() {
        let args = build_gdigrab_segment_args(
            ScreenRegion {
                x: 120,
                y: 80,
                width: 1280,
                height: 720,
            },
            30,
            true,
            Path::new("C:\\temp\\seg_000.mp4"),
        );
        assert!(args.contains(&"gdigrab".to_string()));
        assert!(args.contains(&"desktop".to_string()));
        assert!(args.contains(&"1280x720".to_string()));
        assert!(args.contains(&"30".to_string()));
        assert!(args.contains(&"1".to_string()));
    }

    #[test]
    fn concatenates_multiple_recorded_segments_losslessly() {
        let ffmpeg = match resolve_binary("ffmpeg", None) {
            Ok(b) => b,
            Err(_) => return,
        };
        let work_dir = std::env::temp_dir()
            .join("extraiframe_concat_test")
            .join(uuid::Uuid::new_v4().to_string());
        fs::create_dir_all(&work_dir).expect("create work dir");

        let seg1 = work_dir.join("seg_000.mp4");
        let seg2 = work_dir.join("seg_001.mp4");
        for (seg, color) in [(&seg1, "blue"), (&seg2, "red")] {
            let mut cmd = create_secure_command(&ffmpeg.path);
            cmd.args([
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "lavfi",
                "-i",
                &format!("color=c={color}:s=320x180:d=1:r=20"),
                "-c:v",
                "libx264",
                "-preset",
                "ultrafast",
                "-pix_fmt",
                "yuv420p",
                &seg.to_string_lossy(),
            ]);
            let status = cmd.status().expect("gen segment");
            assert!(status.success());
        }

        let final_mp4 = work_dir.join("final.mp4");
        concat_segments(&ffmpeg.path, &[seg1, seg2], &final_mp4, &work_dir)
            .expect("concat segments");
        assert!(final_mp4.is_file());

        let meta = probe::probe_video(&final_mp4.to_string_lossy(), &MediaToolsConfig::default())
            .expect("probe concatenated mp4");
        assert!(
            meta.duration_seconds >= 1.8 && meta.duration_seconds <= 2.3,
            "expected ~2.0s duration, got {}",
            meta.duration_seconds
        );

        let _ = fs::remove_dir_all(&work_dir);
    }

    #[test]
    fn enumerates_windows_capture_sources_on_windows() {
        let sources = list_capture_sources();
        #[cfg(target_os = "windows")]
        {
            assert!(sources.supported);
            assert!(sources.virtual_bounds.width >= 320);
            assert!(sources.virtual_bounds.height >= 240);
            assert!(!sources.displays.is_empty());
        }
    }
}
