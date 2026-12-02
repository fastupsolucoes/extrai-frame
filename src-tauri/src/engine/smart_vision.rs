use crate::types::{ChangeReason, SmartExtractionOptions, SmartExtractionStats, SmartProfile};

pub const ANALYSIS_WIDTH: usize = 160;
pub const ANALYSIS_HEIGHT: usize = 90;
pub const FRAME_BYTE_LEN: usize = ANALYSIS_WIDTH * ANALYSIS_HEIGHT;

const GRID_COLS: usize = 8;
const GRID_ROWS: usize = 5;
const CELL_W: usize = ANALYSIS_WIDTH / GRID_COLS; // 20 px
const CELL_H: usize = ANALYSIS_HEIGHT / GRID_ROWS; // 18 px
const PIXEL_NOISE_FLOOR: u8 = 10;
const PIXEL_CHANGED_THRESHOLD: u8 = 16;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameComparison {
    pub hash_distance: f64,
    pub global_mad: f64,
    pub peak_region_score: f64,
    pub changed_regions_ratio: f64,
    pub structural_diff: f64,
    pub change_score: f64,
    pub similarity: f64,
    pub reason: ChangeReason,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SelectedSmartCandidate {
    pub timestamp_seconds: f64,
    pub change_score: f64,
    pub reason: ChangeReason,
}

pub fn recommended_analysis_fps(duration_seconds: f64, profile: SmartProfile) -> f64 {
    let base: f64 = match profile {
        SmartProfile::Bugs => 4.0,
        SmartProfile::Ui | SmartProfile::Detailed => 3.0,
        SmartProfile::Tutorials | SmartProfile::Custom => 2.5,
        SmartProfile::General | SmartProfile::Compact => 2.0,
    };

    if duration_seconds > 1200.0 {
        (base * 0.4).max(0.75)
    } else if duration_seconds > 300.0 {
        (base * 0.65).max(1.25)
    } else {
        base
    }
}

pub fn region_weight_for_profile(profile: SmartProfile) -> f64 {
    match profile {
        SmartProfile::Bugs => 0.65,
        SmartProfile::Ui | SmartProfile::Detailed => 0.58,
        SmartProfile::Tutorials | SmartProfile::Compact | SmartProfile::Custom => 0.48,
        SmartProfile::General => 0.28,
    }
}

/// Computes a 64-bit perceptual difference hash (dHash) over a 9x8 downsampled luminance grid.
pub fn compute_dhash_64(gray: &[u8]) -> u64 {
    debug_assert_eq!(gray.len(), FRAME_BYTE_LEN);
    const COLS: usize = 9;
    const ROWS: usize = 8;

    let mut samples = [0u32; COLS * ROWS];
    for r in 0..ROWS {
        let y0 = (r * ANALYSIS_HEIGHT) / ROWS;
        let y1 = ((r + 1) * ANALYSIS_HEIGHT) / ROWS;
        for c in 0..COLS {
            let x0 = (c * ANALYSIS_WIDTH) / COLS;
            let x1 = ((c + 1) * ANALYSIS_WIDTH) / COLS;
            let mut sum: u32 = 0;
            let mut count: u32 = 0;
            for y in y0..y1 {
                let row_offset = y * ANALYSIS_WIDTH;
                for x in x0..x1 {
                    sum += u32::from(gray[row_offset + x]);
                    count += 1;
                }
            }
            samples[r * COLS + c] = sum.checked_div(count).unwrap_or(0);
        }
    }

    let mut hash: u64 = 0;
    let mut bit: u32 = 0;
    for r in 0..ROWS {
        for c in 0..(COLS - 1) {
            if samples[r * COLS + c] < samples[r * COLS + c + 1] {
                hash |= 1u64 << bit;
            }
            bit += 1;
        }
    }
    hash
}

pub fn dhash_distance(a: u64, b: u64) -> f64 {
    f64::from((a ^ b).count_ones()) / 64.0
}

pub fn compute_luminance_stats(gray: &[u8]) -> (f64, f64) {
    if gray.is_empty() {
        return (0.0, 0.0);
    }
    let n = gray.len() as f64;
    let mean = gray.iter().map(|&v| f64::from(v)).sum::<f64>() / n;
    let variance = gray
        .iter()
        .map(|&v| {
            let d = f64::from(v) - mean;
            d * d
        })
        .sum::<f64>()
        / n;
    (mean, variance.sqrt())
}

pub fn is_dark_frame(gray: &[u8]) -> bool {
    let (mean, std_dev) = compute_luminance_stats(gray);
    mean < 18.0 && std_dev < 10.0
}

/// UI-aware visual frame comparison combining:
/// 1. 64-bit perceptual dHash
/// 2. Noise-gated global pixel MAD
/// 3. 8x5 regional grid difference & local structural similarity (detects modals, toasts, errors, menus)
pub fn compare_frames_ui_aware(
    prev: &[u8],
    curr: &[u8],
    prev_hash: u64,
    curr_hash: u64,
    region_weight: f64,
) -> FrameComparison {
    debug_assert_eq!(prev.len(), FRAME_BYTE_LEN);
    debug_assert_eq!(curr.len(), FRAME_BYTE_LEN);

    let hash_distance = dhash_distance(prev_hash, curr_hash);

    let mut global_diff_sum: u64 = 0;
    for (&a, &b) in prev.iter().zip(curr.iter()) {
        let d = a.abs_diff(b);
        if d > PIXEL_NOISE_FLOOR {
            global_diff_sum += u64::from(d);
        }
    }
    let global_mad = (global_diff_sum as f64) / ((FRAME_BYTE_LEN as f64) * 255.0);

    let mut cell_scores = [0.0f64; GRID_COLS * GRID_ROWS];
    let mut structural_diffs = [0.0f64; GRID_COLS * GRID_ROWS];
    let mut changed_regions = 0usize;
    let cell_pixels = (CELL_W * CELL_H) as f64;

    for gr in 0..GRID_ROWS {
        let y0 = gr * CELL_H;
        for gc in 0..GRID_COLS {
            let x0 = gc * CELL_W;
            let mut sum_a = 0.0f64;
            let mut sum_b = 0.0f64;
            let mut sum_sq_a = 0.0f64;
            let mut sum_sq_b = 0.0f64;
            let mut sum_ab = 0.0f64;
            let mut local_diff_sum: u64 = 0;
            let mut local_changed_pixels: u32 = 0;

            for dy in 0..CELL_H {
                let row_offset = (y0 + dy) * ANALYSIS_WIDTH + x0;
                for dx in 0..CELL_W {
                    let idx = row_offset + dx;
                    let a = prev[idx];
                    let b = curr[idx];
                    let af = f64::from(a);
                    let bf = f64::from(b);

                    sum_a += af;
                    sum_b += bf;
                    sum_sq_a += af * af;
                    sum_sq_b += bf * bf;
                    sum_ab += af * bf;

                    let d = a.abs_diff(b);
                    if d > PIXEL_NOISE_FLOOR {
                        local_diff_sum += u64::from(d);
                    }
                    if d > PIXEL_CHANGED_THRESHOLD {
                        local_changed_pixels += 1;
                    }
                }
            }

            let cell_mad = (local_diff_sum as f64) / (cell_pixels * 255.0);
            let changed_ratio = f64::from(local_changed_pixels) / cell_pixels;

            // Local SSIM approximation for structure & luminance shift
            let mu_a = sum_a / cell_pixels;
            let mu_b = sum_b / cell_pixels;
            let var_a = (sum_sq_a / cell_pixels - mu_a * mu_a).max(0.0);
            let var_b = (sum_sq_b / cell_pixels - mu_b * mu_b).max(0.0);
            let cov = sum_ab / cell_pixels - mu_a * mu_b;
            const C1: f64 = 6.5025; // (0.01 * 255)^2
            const C2: f64 = 58.5225; // (0.03 * 255)^2
            let ssim_num = (2.0 * mu_a * mu_b + C1) * (2.0 * cov + C2);
            let ssim_den = (mu_a * mu_a + mu_b * mu_b + C1) * (var_a + var_b + C2);
            let local_ssim = if ssim_den > 0.0 {
                (ssim_num / ssim_den).clamp(0.0, 1.0)
            } else {
                1.0
            };
            let local_struct_diff = 1.0 - local_ssim;

            let cell_score =
                (cell_mad * 1.35 + changed_ratio * 0.55 + local_struct_diff * 0.45).min(1.0);
            let idx = gr * GRID_COLS + gc;
            cell_scores[idx] = cell_score;
            structural_diffs[idx] = local_struct_diff;

            if cell_score >= 0.10 {
                changed_regions += 1;
            }
        }
    }

    cell_scores.sort_by(|a, b| b.total_cmp(a));
    // Average of top-2 most altered regions catches compact UI elements (toasts, errors, menus)
    // while resisting single-pixel cursor jitter.
    let peak_region_score = (cell_scores[0] + cell_scores[1]) * 0.5;
    let changed_regions_ratio = (changed_regions as f64) / ((GRID_COLS * GRID_ROWS) as f64);
    let structural_diff = structural_diffs.iter().sum::<f64>() / ((GRID_COLS * GRID_ROWS) as f64);

    let rw = region_weight.clamp(0.15, 0.75);
    let global_weight = 1.0 - rw;

    let global_component =
        (global_mad * 2.2 + hash_distance * 0.85 + structural_diff * 0.95).min(1.0);
    let regional_component = (peak_region_score * 1.15).min(1.0);

    let change_score = (global_weight * global_component + rw * regional_component).clamp(0.0, 1.0);

    // Similarity measures how redundant the frame is relative to reference.
    // Even if global pixels look 96% similar, a strong localized UI change lowers similarity.
    let effective_diff = change_score.max(peak_region_score * rw);
    let similarity = (1.0 - effective_diff).clamp(0.0, 1.0);

    let reason = if changed_regions_ratio >= 0.40 || global_mad >= 0.14 {
        ChangeReason::SceneChange
    } else if peak_region_score >= 0.14 && changed_regions_ratio < 0.40 {
        ChangeReason::RegionChange
    } else {
        ChangeReason::StructuralChange
    };

    FrameComparison {
        hash_distance,
        global_mad,
        peak_region_score,
        changed_regions_ratio,
        structural_diff,
        change_score,
        similarity,
        reason,
    }
}

pub struct SmartCandidateSelector {
    options: SmartExtractionOptions,
    region_weight: f64,
    change_threshold: f64,
    similarity_cutoff: f64,
    analyzed_samples: u32,
    discarded_duplicates: u32,
    discarded_dark_frames: u32,
    ref_frame: Option<Vec<u8>>,
    ref_hash: u64,
    last_selected_ts: Option<f64>,
    fallback_first_ts: Option<f64>,
    candidates: Vec<SelectedSmartCandidate>,
}

impl SmartCandidateSelector {
    pub fn new(options: SmartExtractionOptions) -> Self {
        let sens = f64::from(options.sensitivity.clamp(10, 100));
        // sensitivity 100 -> 0.045 (very sensitive to subtle UI diffs)
        // sensitivity 72  -> 0.105 (balanced UI default)
        // sensitivity 50  -> 0.155 (general video)
        // sensitivity 10  -> 0.245 (major scene cuts only)
        let change_threshold = 0.265 - (sens / 100.0) * 0.22;
        let similarity_cutoff = f64::from(options.similarity_threshold.clamp(50, 99)) / 100.0;
        let region_weight = region_weight_for_profile(options.profile);

        Self {
            options,
            region_weight,
            change_threshold,
            similarity_cutoff,
            analyzed_samples: 0,
            discarded_duplicates: 0,
            discarded_dark_frames: 0,
            ref_frame: None,
            ref_hash: 0,
            last_selected_ts: None,
            fallback_first_ts: None,
            candidates: Vec::new(),
        }
    }

    pub fn push_sample(&mut self, timestamp_seconds: f64, gray: &[u8]) {
        if gray.len() != FRAME_BYTE_LEN {
            return;
        }
        self.analyzed_samples += 1;
        if self.fallback_first_ts.is_none() {
            self.fallback_first_ts = Some(timestamp_seconds);
        }

        if self.options.skip_dark_frames && is_dark_frame(gray) {
            self.discarded_dark_frames += 1;
            return;
        }

        let curr_hash = compute_dhash_64(gray);

        let Some(ref_frame) = self.ref_frame.as_deref() else {
            self.ref_frame = Some(gray.to_vec());
            self.ref_hash = curr_hash;
            self.last_selected_ts = Some(timestamp_seconds);
            self.candidates.push(SelectedSmartCandidate {
                timestamp_seconds,
                change_score: 1.0,
                reason: ChangeReason::InitialFrame,
            });
            return;
        };

        let cmp = compare_frames_ui_aware(
            ref_frame,
            gray,
            self.ref_hash,
            curr_hash,
            self.region_weight,
        );

        let min_interval = self.options.min_interval_seconds.max(0.0);
        let since_last = self
            .last_selected_ts
            .map(|prev_ts| (timestamp_seconds - prev_ts).max(0.0))
            .unwrap_or(f64::INFINITY);

        let is_duplicate = self.options.remove_duplicates
            && (cmp.similarity >= self.similarity_cutoff
                || (cmp.hash_distance <= 0.032
                    && cmp.global_mad < 0.012
                    && cmp.peak_region_score < 0.08));

        if is_duplicate || cmp.change_score < self.change_threshold {
            self.discarded_duplicates += 1;
            return;
        }

        if since_last < min_interval {
            // Respect minimum capture interval; count as skipped redundancy.
            self.discarded_duplicates += 1;
            return;
        }

        self.ref_frame = Some(gray.to_vec());
        self.ref_hash = curr_hash;
        self.last_selected_ts = Some(timestamp_seconds);
        self.candidates.push(SelectedSmartCandidate {
            timestamp_seconds,
            change_score: (cmp.change_score * 1000.0).round() / 1000.0,
            reason: cmp.reason,
        });
    }

    pub fn finalize(mut self) -> (Vec<SelectedSmartCandidate>, SmartExtractionStats) {
        // If all frames were filtered as dark, fall back to the first observed timestamp.
        if self.candidates.is_empty() {
            if let Some(ts) = self.fallback_first_ts {
                self.candidates.push(SelectedSmartCandidate {
                    timestamp_seconds: ts,
                    change_score: 1.0,
                    reason: ChangeReason::InitialFrame,
                });
            }
        }

        let max_frames = self.options.max_frames.clamp(1, 500) as usize;
        if self.candidates.len() > max_frames {
            let trimmed = self.candidates.len() - max_frames;
            self.discarded_duplicates = self.discarded_duplicates.saturating_add(trimmed as u32);
            self.candidates = select_top_chronological(self.candidates, max_frames);
        }

        let selected_frames = self.candidates.len() as u32;
        let reduction_percent = if self.analyzed_samples > 0 {
            let kept_ratio = f64::from(selected_frames) / f64::from(self.analyzed_samples);
            (((1.0 - kept_ratio).clamp(0.0, 1.0)) * 1000.0).round() / 10.0
        } else {
            0.0
        };

        let stats = SmartExtractionStats {
            analyzed_samples: self.analyzed_samples,
            discarded_duplicates: self.discarded_duplicates,
            discarded_dark_frames: self.discarded_dark_frames,
            selected_frames,
            reduction_percent,
        };

        (self.candidates, stats)
    }
}

/// Preserves chronological coverage (first + last frame) and keeps the highest-impact changes in between.
fn select_top_chronological(
    candidates: Vec<SelectedSmartCandidate>,
    max_frames: usize,
) -> Vec<SelectedSmartCandidate> {
    if candidates.len() <= max_frames {
        return candidates;
    }
    if max_frames == 1 {
        return vec![candidates[0].clone()];
    }

    let last_idx = candidates.len() - 1;
    let mut middle: Vec<(usize, f64)> = candidates
        .iter()
        .enumerate()
        .skip(1)
        .take(last_idx - 1)
        .map(|(i, c)| (i, c.change_score))
        .collect();

    middle.sort_by(|a, b| b.1.total_cmp(&a.1));

    let mut chosen_indices = Vec::with_capacity(max_frames);
    chosen_indices.push(0);
    chosen_indices.push(last_idx);
    for (idx, _) in middle.into_iter().take(max_frames - 2) {
        chosen_indices.push(idx);
    }
    chosen_indices.sort_unstable();

    chosen_indices
        .into_iter()
        .map(|i| candidates[i].clone())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_base_ui_frame() -> Vec<u8> {
        let mut buf = vec![235u8; FRAME_BYTE_LEN];
        // Dark top bar (height 12)
        for y in 0..12 {
            for x in 0..ANALYSIS_WIDTH {
                buf[y * ANALYSIS_WIDTH + x] = 35;
            }
        }
        // Medium gray left sidebar (width 28)
        for y in 12..ANALYSIS_HEIGHT {
            for x in 0..28 {
                buf[y * ANALYSIS_WIDTH + x] = 205;
            }
        }
        buf
    }

    fn draw_rect(buf: &mut [u8], x0: usize, y0: usize, w: usize, h: usize, value: u8) {
        for y in y0..(y0 + h).min(ANALYSIS_HEIGHT) {
            for x in x0..(x0 + w).min(ANALYSIS_WIDTH) {
                buf[y * ANALYSIS_WIDTH + x] = value;
            }
        }
    }

    #[test]
    fn detects_identical_and_slightly_noisy_frames_as_duplicates() {
        let base = make_base_ui_frame();
        let mut noisy = base.clone();
        for (i, px) in noisy.iter_mut().enumerate() {
            if i % 7 == 0 {
                *px = px.saturating_sub(3);
            }
        }

        let h1 = compute_dhash_64(&base);
        let h2 = compute_dhash_64(&noisy);
        let cmp = compare_frames_ui_aware(&base, &noisy, h1, h2, 0.58);
        assert!(cmp.similarity > 0.96);
        assert!(cmp.change_score < 0.04);
    }

    #[test]
    fn detects_compact_ui_toast_error_notification_via_regional_analysis() {
        let base = make_base_ui_frame();
        let mut with_toast = base.clone();
        // Compact toast/error box in top-right corner (~4% of screen area)
        draw_rect(&mut with_toast, 118, 16, 36, 16, 30);

        let h1 = compute_dhash_64(&base);
        let h2 = compute_dhash_64(&with_toast);
        let cmp = compare_frames_ui_aware(&base, &with_toast, h1, h2, 0.58);

        assert!(
            cmp.peak_region_score > 0.35,
            "expected high peak region score for UI toast, got {}",
            cmp.peak_region_score
        );
        assert_eq!(cmp.reason, ChangeReason::RegionChange);
        assert!(cmp.change_score > 0.20);
    }

    #[test]
    fn filters_dark_frames_only_when_enabled() {
        let dark = vec![6u8; FRAME_BYTE_LEN];
        let ui = make_base_ui_frame();
        assert!(is_dark_frame(&dark));
        assert!(!is_dark_frame(&ui));

        let mut opts = SmartExtractionOptions::for_profile(SmartProfile::Ui);
        opts.skip_dark_frames = true;
        let mut selector = SmartCandidateSelector::new(opts);
        selector.push_sample(0.0, &dark);
        selector.push_sample(1.0, &ui);
        let (selected, stats) = selector.finalize();
        assert_eq!(selected.len(), 1);
        assert_eq!(selected[0].timestamp_seconds, 1.0);
        assert_eq!(stats.discarded_dark_frames, 1);

        let mut bug_opts = SmartExtractionOptions::for_profile(SmartProfile::Bugs);
        bug_opts.skip_dark_frames = false;
        let mut bug_selector = SmartCandidateSelector::new(bug_opts);
        bug_selector.push_sample(0.0, &dark);
        bug_selector.push_sample(1.0, &ui);
        let (bug_selected, bug_stats) = bug_selector.finalize();
        assert_eq!(bug_selected.len(), 2);
        assert_eq!(bug_stats.discarded_dark_frames, 0);
    }

    #[test]
    fn enforces_max_frames_while_preserving_chronological_coverage() {
        let mut opts = SmartExtractionOptions::for_profile(SmartProfile::Compact);
        opts.max_frames = 4;
        opts.min_interval_seconds = 0.0;
        opts.sensitivity = 95;
        let mut selector = SmartCandidateSelector::new(opts);

        for step in 0..10 {
            let mut frame = make_base_ui_frame();
            draw_rect(&mut frame, 36 + step * 10, 20, 24, 40, 25);
            selector.push_sample(step as f64, &frame);
        }

        let (selected, _) = selector.finalize();
        assert_eq!(selected.len(), 4);
        assert_eq!(selected[0].timestamp_seconds, 0.0);
        assert_eq!(selected[3].timestamp_seconds, 9.0);
        for pair in selected.windows(2) {
            assert!(pair[1].timestamp_seconds > pair[0].timestamp_seconds);
        }
    }
}
