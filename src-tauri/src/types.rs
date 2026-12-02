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

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ChangeReason {
    InitialFrame,
    SceneChange,
    RegionChange,
    StructuralChange,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change_score: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change_reason: Option<ChangeReason>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExtractionMode {
    Smart,
    Full,
    Interval,
    Count,
    Range,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SmartProfile {
    Ui,
    Bugs,
    Tutorials,
    General,
    Compact,
    Detailed,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SmartExtractionOptions {
    pub profile: SmartProfile,
    pub sensitivity: u8,
    pub similarity_threshold: u8,
    pub min_interval_seconds: f64,
    pub max_frames: u32,
    pub remove_duplicates: bool,
    pub skip_dark_frames: bool,
}

impl Default for SmartExtractionOptions {
    fn default() -> Self {
        Self::for_profile(SmartProfile::Ui)
    }
}

impl SmartExtractionOptions {
    pub fn for_profile(profile: SmartProfile) -> Self {
        match profile {
            SmartProfile::Ui => Self {
                profile,
                sensitivity: 72,
                similarity_threshold: 92,
                min_interval_seconds: 0.8,
                max_frames: 40,
                remove_duplicates: true,
                skip_dark_frames: true,
            },
            SmartProfile::Bugs => Self {
                profile,
                sensitivity: 85,
                similarity_threshold: 95,
                min_interval_seconds: 0.4,
                max_frames: 60,
                remove_duplicates: true,
                skip_dark_frames: false,
            },
            SmartProfile::Tutorials => Self {
                profile,
                sensitivity: 65,
                similarity_threshold: 90,
                min_interval_seconds: 1.2,
                max_frames: 45,
                remove_duplicates: true,
                skip_dark_frames: true,
            },
            SmartProfile::General => Self {
                profile,
                sensitivity: 50,
                similarity_threshold: 85,
                min_interval_seconds: 1.5,
                max_frames: 35,
                remove_duplicates: true,
                skip_dark_frames: true,
            },
            SmartProfile::Compact => Self {
                profile,
                sensitivity: 55,
                similarity_threshold: 88,
                min_interval_seconds: 2.0,
                max_frames: 15,
                remove_duplicates: true,
                skip_dark_frames: true,
            },
            SmartProfile::Detailed => Self {
                profile,
                sensitivity: 80,
                similarity_threshold: 94,
                min_interval_seconds: 0.5,
                max_frames: 80,
                remove_duplicates: true,
                skip_dark_frames: true,
            },
            SmartProfile::Custom => Self {
                profile,
                sensitivity: 70,
                similarity_threshold: 92,
                min_interval_seconds: 0.8,
                max_frames: 40,
                remove_duplicates: true,
                skip_dark_frames: true,
            },
        }
    }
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
    #[serde(default)]
    pub smart_options: Option<SmartExtractionOptions>,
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
    Analyzing,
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
pub struct SmartExtractionStats {
    pub analyzed_samples: u32,
    pub discarded_duplicates: u32,
    pub discarded_dark_frames: u32,
    pub selected_frames: u32,
    pub reduction_percent: f64,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub smart_stats: Option<SmartExtractionStats>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ContextExportKind {
    Folder,
    Zip,
    MarkdownOnly,
    JsonOnly,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextVideoSummary {
    pub file_name: String,
    pub extension: String,
    pub file_size_bytes: u64,
    pub duration_seconds: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub codec: String,
    pub format_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextFrameInput {
    pub file_path: String,
    pub timestamp_seconds: f64,
    pub width: u32,
    pub height: u32,
    pub source: FrameSource,
    pub important: bool,
    pub description: String,
    pub notes: String,
    pub change_reason: Option<ChangeReason>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextExportRequest {
    pub kind: ContextExportKind,
    pub destination_path: String,
    pub overwrite: bool,
    pub language: String,
    pub template_id: String,
    pub title: String,
    pub objective: String,
    pub general_description: String,
    pub instructions: String,
    pub additional_info: String,
    pub video: ContextVideoSummary,
    pub frames: Vec<ContextFrameInput>,
    pub resolution: ResolutionPreset,
    pub output_format: OutputImageFormat,
    pub quality: u8,
    #[serde(default)]
    pub include_mosaic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ContextExportResult {
    pub output_path: String,
    pub kind: ContextExportKind,
    pub exported_frames: u32,
    pub total_bytes: u64,
    pub files_written: Vec<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum MosaicExportKind {
    SingleImage,
    Folder,
    Zip,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MosaicExportRequest {
    pub kind: MosaicExportKind,
    pub destination_path: String,
    pub overwrite: bool,
    pub title: String,
    pub language: String,
    pub columns: u32,
    pub max_images_per_sheet: u32,
    pub cell_width: u32,
    pub spacing: u32,
    pub margin: u32,
    pub background_hex: String,
    pub show_header: bool,
    pub show_numbers: bool,
    pub show_timestamps: bool,
    pub show_descriptions: bool,
    pub output_format: OutputImageFormat,
    pub quality: u8,
    pub frames: Vec<ContextFrameInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MosaicExportResult {
    pub output_path: String,
    pub kind: MosaicExportKind,
    pub sheets_generated: u32,
    pub exported_frames: u32,
    pub sheet_width: u32,
    pub sheet_height: u32,
    pub total_bytes: u64,
    pub files_written: Vec<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ConventionalExportKind {
    ImagesFolder,
    ImagesZip,
    PdfDocument,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PdfLayoutMode {
    OnePerPageLandscape,
    TwoPerPagePortrait,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConventionalExportRequest {
    pub kind: ConventionalExportKind,
    pub destination_path: String,
    pub overwrite: bool,
    pub language: String,
    pub title: String,
    pub naming_pattern: String,
    pub prefix: String,
    pub resolution: ResolutionPreset,
    pub output_format: OutputImageFormat,
    pub quality: u8,
    pub pdf_layout: PdfLayoutMode,
    pub video: ContextVideoSummary,
    pub frames: Vec<ContextFrameInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ConventionalExportResult {
    pub output_path: String,
    pub kind: ConventionalExportKind,
    pub exported_frames: u32,
    pub total_bytes: u64,
    pub files_written: Vec<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ScreenCaptureMode {
    FullScreen,
    Window,
    Region,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenRegion {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub id: String,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindowInfo {
    pub id: String,
    pub title: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenCaptureSources {
    pub supported: bool,
    pub virtual_bounds: ScreenRegion,
    pub displays: Vec<DisplayInfo>,
    pub windows: Vec<WindowInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DesktopPreviewSnapshot {
    pub file_path: String,
    pub bounds: ScreenRegion,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenRecordingRequest {
    pub mode: ScreenCaptureMode,
    pub region: ScreenRegion,
    pub fps: u32,
    pub draw_mouse: bool,
    pub label: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ScreenRecordingState {
    Idle,
    Recording,
    Paused,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenRecordingStatus {
    pub state: ScreenRecordingState,
    pub elapsed_ms: u64,
    pub segments_count: u32,
    pub region: Option<ScreenRegion>,
    pub fps: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenRecordingResult {
    pub file_path: String,
    pub file_name: String,
    pub elapsed_ms: u64,
    pub segments_count: u32,
    pub file_size_bytes: u64,
}
