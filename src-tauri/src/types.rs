use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum BinarySource {
    Custom,
    Bundled,
    Path,
    None,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BinaryStatus {
    pub available: bool,
    pub source: BinarySource,
    pub path: Option<String>,
    pub version: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaToolsCheckResult {
    pub ffmpeg: BinaryStatus,
    pub ffprobe: BinaryStatus,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaToolsConfig {
    pub ffmpeg_path: Option<String>,
    pub ffprobe_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoMetadata {
    pub file_path: String,
    pub file_name: String,
    pub extension: String,
    pub file_size_bytes: u64,
    pub duration_seconds: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub codec: String,
    pub pix_fmt: Option<String>,
    pub format_name: String,
    pub needs_proxy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackSource {
    pub original_path: String,
    pub playback_path: String,
    pub is_proxy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FrameSource {
    Manual,
    Interval,
    Count,
    Range,
    Full,
    Smart,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureFrameRequest {
    pub video_id: String,
    pub file_path: String,
    pub timestamp_seconds: f64,
    pub sequence_number: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CapturedFrame {
    pub id: String,
    pub video_id: String,
    pub sequence_number: u32,
    pub timestamp_seconds: f64,
    pub file_name: String,
    pub file_path: String,
    pub thumbnail_path: String,
    pub width: u32,
    pub height: u32,
    pub source: FrameSource,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExtractionMode {
    Full,
    Interval,
    Count,
    Range,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum RangeSubMode {
    Interval,
    Count,
    Full,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum OutputImageFormat {
    Png,
    Jpg,
    Webp,
}

impl OutputImageFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Jpg => "jpg",
            Self::Webp => "webp",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ResolutionPreset {
    Original,
    P1080,
    P720,
    P480,
}

impl ResolutionPreset {
    pub fn max_height(self) -> Option<u32> {
        match self {
            Self::Original => None,
            Self::P1080 => Some(1080),
            Self::P720 => Some(720),
            Self::P480 => Some(480),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractionRequest {
    pub job_id: String,
    pub video_id: String,
    pub file_path: String,
    pub mode: ExtractionMode,
    pub interval_seconds: Option<f64>,
    pub frame_count: Option<u32>,
    pub range_start: Option<f64>,
    pub range_end: Option<f64>,
    pub range_sub_mode: Option<RangeSubMode>,
    pub resolution: ResolutionPreset,
    pub output_format: OutputImageFormat,
    pub quality: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ExtractionEstimate {
    pub estimated_frames: u32,
    pub estimated_disk_bytes: u64,
    pub effective_duration_seconds: f64,
    pub output_width: u32,
    pub output_height: u32,
    pub is_high_volume: bool,
    pub requires_confirmation: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExtractionPhase {
    Preparing,
    Extracting,
    Finalizing,
    Completed,
    Cancelled,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ExtractionProgressEvent {
    pub job_id: String,
    pub video_id: String,
    pub phase: ExtractionPhase,
    pub processed_frames: u32,
    pub estimated_total_frames: u32,
    pub percent: f64,
    pub elapsed_ms: u64,
    pub estimated_remaining_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ExtractionResult {
    pub job_id: String,
    pub video_id: String,
    pub frames: Vec<CapturedFrame>,
    pub total_frames: u32,
    pub total_disk_bytes: u64,
    pub elapsed_ms: u64,
    pub cancelled: bool,
}
